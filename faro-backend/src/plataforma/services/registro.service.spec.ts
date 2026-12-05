import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RelojFijo } from '@common/reloj/reloj-fijo';
import { EVENTOS_BITACORA } from '@seguridad/constants/eventos-bitacora';
import { BitacoraService } from '@seguridad/services/bitacora.service';
import * as clave from '@seguridad/utils/clave';
import {
  DatosRegistro,
  MENSAJE_REGISTRO_RECHAZADO,
  RegistroService,
} from './registro.service';

const datos = (): DatosRegistro => ({
  negocio: {
    nombre: 'Tienda Ana',
    metodoValuacion: 'PPP',
    regimen: 'GENERAL',
    fechaInicio: '2026-11-01',
  },
  dueno: {
    nombre: 'Ana',
    usuario: 'ana@correo.com',
    correo: 'ana@correo.com',
    clave: 'una-clave-larga',
  },
});

describe('RegistroService', () => {
  let orden: string[];
  let existe: boolean;
  let transaction: jest.Mock;
  let registrarAcceso: jest.Mock;
  let servicio: RegistroService;

  beforeEach(() => {
    orden = [];
    existe = false;
    jest.spyOn(clave, 'hashearClave').mockImplementation(() => {
      orden.push('hash');
      return Promise.resolve('hash-bcrypt');
    });
    const qb = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getExists: jest.fn(() => {
        orden.push('consulta-correo');
        return Promise.resolve(existe);
      }),
    };
    transaction = jest.fn().mockResolvedValue({ idNegocio: 10, idUsuario: 20 });
    registrarAcceso = jest.fn().mockResolvedValue(undefined);
    const dataSource = {
      getRepository: () => ({ createQueryBuilder: () => qb }),
      transaction,
    } as unknown as DataSource;
    servicio = new RegistroService(dataSource, new RelojFijo('2026-11-15'), {
      registrarAcceso,
    } as unknown as BitacoraService);
  });

  afterEach(() => jest.restoreAllMocks());

  it('registra, responde sin sesión y deja NEGOCIO_REGISTRADO con el dueño como actor', async () => {
    const respuesta = await servicio.registrar(datos(), {
      debeCambiarClave: false,
    });
    expect(respuesta).toEqual({ idNegocio: 10, usuario: 'ana@correo.com' });
    expect(registrarAcceso).toHaveBeenCalledWith(
      EVENTOS_BITACORA.NEGOCIO_REGISTRADO,
      { idUsuario: 20, idNegocio: 10 },
      { idNegocio: 10 },
    );
  });

  it('B2: corre bcrypt antes de comprobar si el correo existe', async () => {
    await servicio.registrar(datos(), { debeCambiarClave: false });
    expect(orden).toEqual(['hash', 'consulta-correo']);
  });

  it('B2: con el correo repetido también corrió bcrypt, antes de rechazar', async () => {
    existe = true;
    await expect(
      servicio.registrar(datos(), { debeCambiarClave: false }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(orden).toEqual(['hash', 'consulta-correo']);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('B1: el correo repetido da el 409 genérico y el motivo real va a la bitácora, sin la clave', async () => {
    existe = true;
    const datosLargos = datos();
    datosLargos.dueno.usuario = `${'a'.repeat(120)}@x.com`;
    await expect(
      servicio.registrar(datosLargos, { debeCambiarClave: false }),
    ).rejects.toThrow(MENSAJE_REGISTRO_RECHAZADO);

    expect(registrarAcceso).toHaveBeenCalledTimes(1);
    const [evento, actor, detalle] = registrarAcceso.mock.calls[0] as [
      string,
      unknown,
      { motivo: string; usuario: string },
    ];
    expect(evento).toBe(EVENTOS_BITACORA.REGISTRO_RECHAZADO);
    expect(actor).toBeNull();
    expect(detalle.motivo).toBe('CORREO_EXISTENTE');
    expect(detalle.usuario).toHaveLength(100);
    expect(JSON.stringify(detalle)).not.toContain('una-clave-larga');
  });

  it('B4: dos registros simultáneos (23505 en uq_usuario_login) dan el mismo 409 genérico', async () => {
    transaction.mockRejectedValue({
      driverError: { code: '23505', constraint: 'uq_usuario_login' },
    });
    await expect(
      servicio.registrar(datos(), { debeCambiarClave: false }),
    ).rejects.toThrow(MENSAJE_REGISTRO_RECHAZADO);
    expect(registrarAcceso).toHaveBeenCalledWith(
      EVENTOS_BITACORA.REGISTRO_RECHAZADO,
      null,
      expect.objectContaining({ motivo: 'CORREO_EXISTENTE' }),
    );
  });

  it('cualquier otro error de la transacción se propaga y no registra nada', async () => {
    const fallo = new Error('boom');
    transaction.mockRejectedValue(fallo);
    await expect(
      servicio.registrar(datos(), { debeCambiarClave: false }),
    ).rejects.toBe(fallo);
    expect(registrarAcceso).not.toHaveBeenCalled();
  });

  it('un 23505 de otra restricción no se disfraza de correo repetido', async () => {
    const otro = { driverError: { code: '23505', constraint: 'uq_otra' } };
    transaction.mockRejectedValue(otro);
    await expect(
      servicio.registrar(datos(), { debeCambiarClave: false }),
    ).rejects.toBe(otro);
  });

  it.each(['2026-11-15', '2025-09-01', '2026-12-01', 'x'])(
    'rechaza una fecha de inicio inválida (%s) con 400, antes de hashear',
    async (fechaInicio) => {
      const d = datos();
      d.negocio.fechaInicio = fechaInicio;
      await expect(
        servicio.registrar(d, { debeCambiarClave: false }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(orden).toEqual([]);
    },
  );
});

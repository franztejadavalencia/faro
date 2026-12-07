import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { EVENTOS_BITACORA } from '../../constants/eventos-bitacora';
import { Usuario } from '../../entities/usuario.entity';
import { BitacoraService } from '../../services/bitacora.service';
import { UsuarioClaveService } from './usuario-clave.service';

jest.mock('../../utils/clave', () => ({
  ...jest.requireActual('../../utils/clave'),
  hashearClave: jest.fn(async (clave: string) => `hash(${clave})`),
}));

function armar() {
  const ejecutar = jest.fn().mockResolvedValue(undefined);
  const encadenable: Record<string, jest.Mock> = {};
  for (const m of ['update', 'set', 'where']) {
    encadenable[m] = jest.fn().mockReturnValue(encadenable);
  }
  encadenable.execute = ejecutar;
  const usuarios = {
    createQueryBuilder: () => encadenable,
  } as unknown as Repository<Usuario>;
  const registrar = jest.fn().mockResolvedValue(undefined);
  const registrarEnNegocio = jest.fn().mockResolvedValue(undefined);
  const bitacora = {
    registrar,
    registrarEnNegocio,
  } as unknown as BitacoraService;
  return {
    registrar,
    registrarEnNegocio,
    servicio: new UsuarioClaveService(usuarios, bitacora),
  };
}

const dueno = { idUsuario: 5, idNegocio: 7 };

describe('UsuarioClaveService: dónde queda el evento (D16)', () => {
  it('con un actor del NEGOCIO escribe en la bitácora del contexto', async () => {
    const { registrar, registrarEnNegocio, servicio } = armar();
    await servicio.restablecer(dueno, 'temporal-1', {
      tipo: 'NEGOCIO',
      idUsuario: 5,
    });
    expect(registrar).toHaveBeenCalledWith(
      EVENTOS_BITACORA.CLAVE_RESTABLECIDA,
      { idUsuarioObjetivo: 5, actor: 'NEGOCIO' },
    );
    expect(registrarEnNegocio).not.toHaveBeenCalled();
  });

  it('con un actor de PLATAFORMA escribe en la bitácora del negocio del objetivo, con el motivo', async () => {
    const { registrar, registrarEnNegocio, servicio } = armar();
    await servicio.restablecer(
      dueno,
      'temporal-1',
      { tipo: 'PLATAFORMA', idUsuario: 1 },
      'el dueño la olvidó',
    );
    expect(registrarEnNegocio).toHaveBeenCalledWith(
      7,
      EVENTOS_BITACORA.CLAVE_RESTABLECIDA,
      {
        idUsuarioObjetivo: 5,
        actor: 'PLATAFORMA',
        motivo: 'el dueño la olvidó',
      },
    );
    expect(registrar).not.toHaveBeenCalled();
  });

  it('desbloquear: el mismo reparto, y sin motivo no lo agrega', async () => {
    const { registrar, registrarEnNegocio, servicio } = armar();
    await servicio.desbloquear(dueno, { tipo: 'PLATAFORMA', idUsuario: 1 });
    expect(registrarEnNegocio).toHaveBeenCalledWith(
      7,
      EVENTOS_BITACORA.USUARIO_DESBLOQUEADO,
      { idUsuarioObjetivo: 5, actor: 'PLATAFORMA' },
    );
    await servicio.desbloquear(dueno, { tipo: 'NEGOCIO', idUsuario: 5 });
    expect(registrar).toHaveBeenCalledWith(
      EVENTOS_BITACORA.USUARIO_DESBLOQUEADO,
      { idUsuarioObjetivo: 5, actor: 'NEGOCIO' },
    );
  });

  it('la plataforma no actúa sobre un usuario sin negocio', async () => {
    const { servicio } = armar();
    await expect(
      servicio.desbloquear(
        { idUsuario: 1, idNegocio: null },
        { tipo: 'PLATAFORMA', idUsuario: 1 },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('la clave temporal nunca va a la bitácora', async () => {
    const { registrarEnNegocio, servicio } = armar();
    await servicio.restablecer(dueno, 'temporal-secreta', {
      tipo: 'PLATAFORMA',
      idUsuario: 1,
    });
    expect(JSON.stringify(registrarEnNegocio.mock.calls)).not.toContain(
      'temporal-secreta',
    );
  });
});

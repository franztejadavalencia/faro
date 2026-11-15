import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { BitacoraActividad } from '@common/actividad/bitacora-actividad.entity';
import { RequestContextService } from '@common/services/request-context.service';
import { BitacoraActividadService } from './bitacora-actividad.service';

function armar(filas: unknown[] = []) {
  const qb = {
    leftJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    offset: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    getCount: jest.fn().mockResolvedValue(filas.length),
    getRawMany: jest.fn().mockResolvedValue(filas),
  };
  const repositorio = {
    createQueryBuilder: jest.fn(() => qb),
  } as unknown as Repository<BitacoraActividad>;
  const contexto = new RequestContextService();
  return {
    qb,
    repositorio,
    contexto,
    servicio: new BitacoraActividadService(repositorio, contexto),
  };
}

describe('BitacoraActividadService.consultar', () => {
  it('falla cerrado: sin negocio en el contexto responde 403 y no consulta', async () => {
    const { servicio, repositorio } = armar();
    await expect(servicio.consultar({})).rejects.toThrow(ForbiddenException);
    expect(repositorio.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('el usuario de plataforma (negocio nulo) tampoco consulta', async () => {
    const { servicio, contexto } = armar();
    await expect(
      contexto.ejecutarConContexto({ idUsuario: 1, idNegocio: null }, () =>
        servicio.consultar({}),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('filtra por el negocio del contexto y busca el Nº por prefijo', async () => {
    const { servicio, contexto, qb } = armar();
    await contexto.ejecutarConContexto({ idUsuario: 1, idNegocio: 7 }, () =>
      servicio.consultar({ idSolicitud: '0f8fad5b', modulo: 'usuarios' }),
    );
    expect(qb.where).toHaveBeenCalledWith('a.idNegocio = :idNegocio', {
      idNegocio: 7,
    });
    expect(qb.andWhere).toHaveBeenCalledWith(
      'CAST(a.idSolicitud AS text) LIKE :solicitud',
      { solicitud: '0f8fad5b%' },
    );
    expect(qb.andWhere).toHaveBeenCalledWith('a.modulo = :modulo', {
      modulo: 'usuarios',
    });
  });

  it('desde posterior a hasta es 400', async () => {
    const { servicio, contexto } = armar();
    await expect(
      contexto.ejecutarConContexto({ idUsuario: 1, idNegocio: 7 }, () =>
        servicio.consultar({ desde: '2026-11-10', hasta: '2026-11-01' }),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('arma el usuario con su nombre y deja null un pedido sin sesión', async () => {
    const base = {
      fecha: new Date(),
      metodo: 'POST',
      ruta: '/api/usuarios',
      modulo: 'usuarios',
      opcion: 'crear',
      estadoHttp: 201,
      ip: null,
      idSolicitud: '0f8fad5b-d9cb-469f-a165-70867728950e',
    };
    const { servicio, contexto } = armar([
      {
        ...base,
        id: 2,
        idUsuario: 5,
        nombre: 'Ana',
        paterno: 'Pérez',
        materno: null,
      },
      {
        ...base,
        id: 1,
        idUsuario: null,
        nombre: null,
        paterno: null,
        materno: null,
      },
    ]);
    const pagina = await contexto.ejecutarConContexto(
      { idUsuario: 1, idNegocio: 7 },
      () => servicio.consultar({}),
    );
    expect(pagina.items[0].usuario).toEqual({ id: 5, nombre: 'Ana Pérez' });
    expect(pagina.items[1].usuario).toBeNull();
    expect(pagina).toMatchObject({ total: 2, pagina: 1, tamano: 50 });
  });
});

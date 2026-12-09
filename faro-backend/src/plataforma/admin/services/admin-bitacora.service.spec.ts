import { Repository } from 'typeorm';
import { Bitacora } from '@seguridad/entities/bitacora.entity';
import { EVENTOS_BITACORA } from '@seguridad/constants/eventos-bitacora';
import { EVENTOS_DE_ADMIN } from '../constants/admin.constants';
import { AdminBitacoraService } from './admin-bitacora.service';

/** Recorre el `Brackets` con un constructor falso y devuelve el SQL y los parámetros. */
function armar() {
  const donde: { sql: string; parametros?: Record<string, unknown> }[] = [];
  const consulta: Record<string, jest.Mock> = {};
  for (const m of [
    'leftJoin',
    'select',
    'orderBy',
    'addOrderBy',
    'skip',
    'take',
  ]) {
    consulta[m] = jest.fn().mockReturnValue(consulta);
  }
  consulta.where = jest.fn((cond: unknown) => {
    const interno = {
      where: (sql: string) => {
        donde.push({ sql });
        return interno;
      },
      orWhere: (sql: string, parametros?: Record<string, unknown>) => {
        donde.push({ sql, parametros });
        return interno;
      },
    };
    (cond as { whereFactory: (q: unknown) => void }).whereFactory(interno);
    return consulta;
  });
  consulta.andWhere = jest.fn().mockReturnValue(consulta);
  consulta.getManyAndCount = jest.fn().mockResolvedValue([[], 0]);
  const repositorio = {
    createQueryBuilder: () => consulta,
  } as unknown as Repository<Bitacora>;
  return { donde, consulta, servicio: new AdminBitacoraService(repositorio) };
}

describe('AdminBitacoraService: qué ve la plataforma (D16, respuesta 1)', () => {
  it('muestra las filas sin negocio o una acción del admin: lista cerrada Y autor de plataforma', async () => {
    const { donde, servicio } = armar();
    await servicio.consultar({});
    expect(donde[0].sql).toBe('b.idNegocio IS NULL');
    const accion = donde[1];
    expect(accion.sql).toContain('b.evento IN (:...eventosDeAdmin)');
    expect(accion.sql).toContain('u.idNegocio IS NULL');
    expect(accion.sql).toContain('u.idUsuario IS NOT NULL');
    expect(accion.parametros).toEqual({
      eventosDeAdmin: [...EVENTOS_DE_ADMIN],
    });
  });

  it('la lista cerrada son solo las cinco acciones del admin y ningún evento comercial', () => {
    expect([...EVENTOS_DE_ADMIN].sort()).toEqual(
      [
        'CLAVE_RESTABLECIDA',
        'NEGOCIO_ACTIVADO',
        'NEGOCIO_SUSPENDIDO',
        'RESTABLECIMIENTO_2FA',
        'USUARIO_DESBLOQUEADO',
      ].sort(),
    );
    for (const comercial of [
      EVENTOS_BITACORA.CIERRE_MES,
      EVENTOS_BITACORA.REAPERTURA_MES,
      EVENTOS_BITACORA.ANULACION_DOCUMENTO,
      EVENTOS_BITACORA.CAMBIO_REGIMEN,
      EVENTOS_BITACORA.LOGIN_OK,
    ]) {
      expect(EVENTOS_DE_ADMIN as readonly string[]).not.toContain(comercial);
    }
  });

  it('nunca pide el user_agent', async () => {
    const { consulta, servicio } = armar();
    await servicio.consultar({});
    const campos = (consulta.select.mock.calls[0] as [string[]])[0];
    expect(campos).not.toContain('b.userAgent');
    expect(campos).toContain('b.idNegocio');
  });

  it('cada fila trae el nombre del negocio afectado, o `null` sin negocio (V12)', async () => {
    const { consulta, servicio } = armar();
    const fila = { evento: 'LOGIN_FALLIDO', usuario: null, detalle: null };
    consulta.getManyAndCount.mockResolvedValue([
      [
        {
          ...fila,
          idBitacora: 2,
          idNegocio: 4,
          negocio: { idNegocio: 4, nombre: 'Tienda Demo' },
        },
        { ...fila, idBitacora: 1, idNegocio: null, negocio: null },
      ],
      2,
    ]);
    const { items } = await servicio.consultar({});
    expect(items.map((i) => i.negocio)).toEqual(['Tienda Demo', null]);
    const campos = (consulta.select.mock.calls[0] as [string[]])[0];
    expect(campos.filter((c) => c.startsWith('n.'))).toEqual([
      'n.idNegocio',
      'n.nombre',
    ]);
  });

  it('los filtros se suman con AND al criterio de visibilidad', async () => {
    const { consulta, servicio } = armar();
    await servicio.consultar({
      evento: 'NEGOCIO_SUSPENDIDO',
      idNegocio: 4,
      desde: '2026-01-01',
      hasta: '2026-01-31',
    });
    const andWhere = consulta.andWhere.mock.calls.map((c) => c[0] as string);
    expect(andWhere).toEqual(
      expect.arrayContaining([
        'b.evento = :evento',
        'b.idNegocio = :idNegocio',
        expect.stringContaining('b.fecha >='),
        expect.stringContaining('b.fecha <'),
      ]),
    );
  });
});

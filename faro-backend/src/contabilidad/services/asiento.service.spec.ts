import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { EntityManager, EntityTarget } from 'typeorm';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { CorrelativoService } from '@plataforma/services/correlativo.service';
import { PeriodoService } from '@plataforma/services/periodo.service';
import { AsientoDetalle } from '../entities/asiento-detalle.entity';
import { Asiento } from '../entities/asiento.entity';
import { Cuenta } from '../entities/cuenta.entity';
import { AsientoDescuadradoError } from '../errors/asiento-descuadrado.error';
import type { AsientoConstruido } from '../types/asiento.types';
import { AsientoService } from './asiento.service';

const d = (v: Decimal.Value) => new Decimal(v);
const CUENTAS = [
  { idCuenta: 1, codigoSistema: 'CAJA', usaAuxiliarProducto: false },
  { idCuenta: 4, codigoSistema: 'INVENTARIO', usaAuxiliarProducto: true },
  { idCuenta: 20, codigoSistema: null, usaAuxiliarProducto: false },
];

const compra: AsientoConstruido = {
  glosa: 'Compra N° 1',
  lineas: [
    {
      cuenta: { codigoSistema: 'INVENTARIO' },
      idProducto: 9,
      debe: d(100),
      haber: d(0),
    },
    {
      cuenta: { codigoSistema: 'CAJA' },
      idProducto: null,
      debe: d(0),
      haber: d(100),
    },
  ],
};

const ORIGINAL = {
  idAsiento: 50,
  numero: 7,
  fecha: '2026-11-10',
  glosa: 'Compra N° 1',
  tipo: 'AUTOMATICO',
  idCompra: 3,
  idVenta: null,
  idGasto: null,
  idAjusteInventario: null,
};

/** Fakes que anotan el orden de las llamadas (los pasos de §8 y §9). */
function armar(
  opciones: { original?: object | null; yaRevertido?: boolean } = {},
) {
  const pasos: string[] = [];
  const insertados: {
    cabecera?: Partial<Asiento>;
    lineas?: Partial<AsientoDetalle>[];
  } = {};
  const original =
    opciones.original === undefined ? ORIGINAL : opciones.original;

  const findOne = jest.fn((o: { lock?: unknown }) => {
    pasos.push(o.lock ? 'asiento FOR UPDATE' : 'leer asiento');
    return Promise.resolve(original);
  });
  interface Builder {
    andWhere: jest.Mock<Builder>;
    getMany: jest.Mock<Promise<typeof CUENTAS>>;
  }
  const qb: Builder = {
    andWhere: jest.fn((): Builder => qb),
    getMany: jest.fn(() => {
      pasos.push('cuentas');
      return Promise.resolve(CUENTAS);
    }),
  };
  const repos = new Map<unknown, object>([
    [
      Asiento,
      {
        findOne,
        exists: jest.fn(() => Promise.resolve(opciones.yaRevertido ?? false)),
      },
    ],
    [
      AsientoDetalle,
      {
        find: jest.fn(() =>
          Promise.resolve([
            {
              idCuenta: 4,
              usaAuxiliarProducto: true,
              idProducto: 9,
              debe: d(100),
              haber: d(0),
            },
            {
              idCuenta: 1,
              usaAuxiliarProducto: false,
              idProducto: null,
              debe: d(0),
              haber: d(100),
            },
          ]),
        ),
      },
    ],
    [Cuenta, { createQueryBuilder: () => qb }],
  ]);
  const negocios = {
    para: (entidad: EntityTarget<unknown>) => repos.get(entidad),
  } as unknown as NegocioRepositoryFactory;
  const periodos = {
    asegurarAbierto: jest.fn(() => {
      pasos.push('periodo');
      return Promise.resolve({});
    }),
  } as unknown as PeriodoService;
  const correlativos = {
    siguiente: jest.fn(() => {
      pasos.push('correlativo');
      return Promise.resolve(8);
    }),
  } as unknown as CorrelativoService;
  const manager = {
    getRepository: (entidad: unknown) => ({
      create: (x: object) => x,
      save: (x: object) => {
        if (entidad === Asiento) {
          pasos.push('insertar asiento');
          insertados.cabecera = x;
          return Promise.resolve({ ...x, idAsiento: 51 });
        }
        pasos.push('insertar líneas');
        insertados.lineas = x as Partial<AsientoDetalle>[];
        return Promise.resolve(x);
      },
    }),
  } as unknown as EntityManager;
  const servicio = new AsientoService(negocios, periodos, correlativos);
  return { servicio, manager, pasos, insertados, qb };
}

describe('AsientoService.registrar', () => {
  it('sigue el orden de §8 con una sola consulta de cuentas', async () => {
    const { servicio, manager, pasos, insertados, qb } = armar();
    const asiento = await servicio.registrar(manager, {
      origen: { tipo: 'COMPRA', id: 3 },
      fecha: '2026-11-10',
      construido: compra,
    });
    expect(pasos).toEqual([
      'periodo',
      'cuentas',
      'correlativo',
      'insertar asiento',
      'insertar líneas',
    ]);
    expect(qb.getMany).toHaveBeenCalledTimes(1);
    expect(asiento?.idAsiento).toBe(51);
    expect(insertados.cabecera).toEqual({
      numero: 8,
      fecha: '2026-11-10',
      glosa: 'Compra N° 1',
      tipo: 'AUTOMATICO',
      idCompra: 3,
    });
    expect(insertados.lineas).toEqual([
      expect.objectContaining({
        idAsiento: 51,
        idCuenta: 4,
        usaAuxiliarProducto: true,
        idProducto: 9,
      }),
      expect.objectContaining({
        idAsiento: 51,
        idCuenta: 1,
        usaAuxiliarProducto: false,
        idProducto: null,
      }),
    ]);
  });

  it('sin líneas (valor cero, decisión 191): devuelve null y no inserta', async () => {
    const { servicio, manager, pasos } = armar();
    await expect(
      servicio.registrar(manager, {
        origen: { tipo: 'COMPRA', id: 3 },
        fecha: '2026-11-10',
        construido: { glosa: 'Compra N° 2', lineas: [] },
      }),
    ).resolves.toBeNull();
    expect(pasos).toEqual(['periodo']);
  });

  it('descuadrado: AsientoDescuadradoError antes de consultar cuentas y del correlativo', async () => {
    const { servicio, manager, pasos } = armar();
    await expect(
      servicio.registrar(manager, {
        origen: { tipo: 'COMPRA', id: 3 },
        fecha: '2026-11-10',
        construido: {
          glosa: 'Mal',
          lineas: [
            compra.lineas[0],
            { ...compra.lineas[1], haber: d('99.99') },
          ],
        },
      }),
    ).rejects.toBeInstanceOf(AsientoDescuadradoError);
    expect(pasos).toEqual(['periodo']);
  });

  it.each([
    [
      'una cuenta con auxiliar sin producto',
      { cuenta: { codigoSistema: 'INVENTARIO' as const }, idProducto: null },
      'necesita el producto',
    ],
    [
      'una cuenta sin auxiliar con producto',
      { cuenta: { idCuenta: 20 }, idProducto: 9 },
      'no lleva producto',
    ],
    [
      'una cuenta que no está (otro negocio, inactiva o agrupadora)',
      { cuenta: { idCuenta: 999 }, idProducto: null },
      'no existe en el negocio',
    ],
  ])(
    '%s: Error (500) sin tomar el correlativo',
    async (_caso, cambio, mensaje) => {
      const { servicio, manager, pasos } = armar();
      await expect(
        servicio.registrar(manager, {
          origen: { tipo: 'COMPRA', id: 3 },
          fecha: '2026-11-10',
          construido: {
            glosa: 'Mal',
            lineas: [{ ...compra.lineas[0], ...cambio }, compra.lineas[1]],
          },
        }),
      ).rejects.toThrow(mensaje);
      expect(pasos).not.toContain('correlativo');
    },
  );
});

describe('AsientoService.revertir', () => {
  it('orden de §9: asegurarAbierto antes del FOR UPDATE; inserta el inverso', async () => {
    const { servicio, manager, pasos, insertados } = armar();
    await servicio.revertir(manager, { idAsiento: 50, fecha: '2026-11-12' });
    expect(pasos).toEqual([
      'leer asiento',
      'periodo',
      'asiento FOR UPDATE',
      'correlativo',
      'insertar asiento',
      'insertar líneas',
    ]);
    expect(insertados.cabecera).toEqual({
      numero: 8,
      fecha: '2026-11-12',
      glosa: 'Reversión del asiento N° 7 · Compra N° 1',
      tipo: 'REVERSION',
      idCompra: 3,
      idVenta: null,
      idGasto: null,
      idAjusteInventario: null,
      idAsientoRevertido: 50,
    });
    expect(
      insertados.lineas?.map((l) => [
        l.idCuenta,
        l.idProducto,
        l.debe?.toFixed(2),
        l.haber?.toFixed(2),
      ]),
    ).toEqual([
      [4, 9, '0.00', '100.00'],
      [1, null, '100.00', '0.00'],
    ]);
  });

  it('404 si no es del negocio', async () => {
    const { servicio, manager } = armar({ original: null });
    await expect(
      servicio.revertir(manager, { idAsiento: 50, fecha: '2026-11-12' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('409 si es una reversión, sin bloquear nada', async () => {
    const { servicio, manager, pasos } = armar({
      original: { ...ORIGINAL, tipo: 'REVERSION' },
    });
    await expect(
      servicio.revertir(manager, { idAsiento: 50, fecha: '2026-11-12' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(pasos).toEqual(['leer asiento']);
  });

  it.each(['2026-11-09', '2026-12-01'])(
    'fecha %s: 400 antes de asegurar el periodo',
    async (fecha) => {
      const { servicio, manager, pasos } = armar();
      await expect(
        servicio.revertir(manager, { idAsiento: 50, fecha }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(pasos).toEqual(['leer asiento']);
    },
  );

  it('409 si ya fue revertido, con la fila bloqueada y sin correlativo', async () => {
    const { servicio, manager, pasos } = armar({ yaRevertido: true });
    await expect(
      servicio.revertir(manager, { idAsiento: 50, fecha: '2026-11-12' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(pasos).toEqual(['leer asiento', 'periodo', 'asiento FOR UPDATE']);
  });
});

describe('AsientoService.delDocumento', () => {
  it('busca el AUTOMATICO por la columna del documento', async () => {
    const { servicio, manager } = armar();
    await servicio.delDocumento(manager, { tipo: 'VENTA', id: 4 });
    const repo = (
      servicio as unknown as { negocios: NegocioRepositoryFactory }
    ).negocios.para(Asiento) as unknown as { findOne: jest.Mock };
    expect(repo.findOne).toHaveBeenLastCalledWith({
      where: { tipo: 'AUTOMATICO', idVenta: 4 },
    });
  });
});

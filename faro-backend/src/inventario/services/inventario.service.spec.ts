import { BadRequestException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { EntityManager, EntityTarget } from 'typeorm';
import { RequestContextService } from '@common/services/request-context.service';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { Producto } from '@catalogo/entities/producto.entity';
import { Sucursal } from '@plataforma/entities/sucursal.entity';
import { redondearCosto } from '@common/utils/math.utils';
import { Existencia } from '../entities/existencia.entity';
import { marcarBloqueadas } from '../types/inventario.types';
import { InventarioService } from './inventario.service';

const d = (v: Decimal.Value) => new Decimal(v);

interface Opciones {
  sucursalPropia?: boolean;
  /** Existencias que «encuentra» la lectura (por defecto, todas las pedidas). */
  encontradas?: number[];
  inactivo?: number;
  ultimo?: string | null;
}

/** Fakes que anotan los pasos y los argumentos del bloqueo (paso 2 de §9). */
function armar(opciones: Opciones = {}) {
  const pasos: string[] = [];
  const argumentos: Record<string, unknown> = {};
  const existencia = (idProducto: number) =>
    ({
      idProducto,
      cantidad: d(2),
      valor: d(10),
      costoPromedio: d(5),
      fechaUltimoMovimiento:
        opciones.ultimo === undefined ? '2026-11-10' : opciones.ultimo,
    }) as unknown as Existencia;
  const repos = new Map<unknown, object>([
    [
      Sucursal,
      {
        exists: () => {
          pasos.push('sucursal');
          return Promise.resolve(opciones.sucursalPropia ?? true);
        },
      },
    ],
    [
      Existencia,
      {
        find: (o: { where: { idProducto: { value: number[] } } }) => {
          pasos.push('existencias FOR UPDATE');
          argumentos.existencias = o;
          const ids = opciones.encontradas ?? o.where.idProducto.value;
          return Promise.resolve(ids.map(existencia));
        },
      },
    ],
    [
      Producto,
      {
        find: (o: { where: { idProducto: { value: number[] } } }) => {
          pasos.push('productos FOR SHARE');
          argumentos.productos = o;
          return Promise.resolve(
            o.where.idProducto.value.map((id) => ({
              idProducto: id,
              nombre: `P${id}`,
              idEstado: id === opciones.inactivo ? 0 : 1,
            })),
          );
        },
      },
    ],
  ]);
  const negocios = {
    para: (entidad: EntityTarget<unknown>) => repos.get(entidad),
  } as unknown as NegocioRepositoryFactory;
  const manager = {
    query: (_sql: string, params: unknown[]) => {
      pasos.push('crear existencias');
      argumentos.insertar = params;
      return Promise.resolve([]);
    },
    getRepository: () => ({
      findOneByOrFail: () => {
        pasos.push('método de valuación');
        return Promise.resolve({ metodoValuacion: 'PPP' });
      },
    }),
  } as unknown as EntityManager;
  const contexto = new RequestContextService();
  const servicio = new InventarioService(negocios, contexto);
  const conNegocio = <T>(fn: () => Promise<T>) =>
    contexto.ejecutarConContexto({ idNegocio: 1, idUsuario: 5 }, fn);
  return { servicio, manager, pasos, argumentos, conNegocio };
}

describe('InventarioService.bloquearExistencias (paso 2 de §9)', () => {
  it('crea, bloquea en orden de id_producto, bloquea los productos y lee el método', async () => {
    const { servicio, manager, pasos, argumentos, conNegocio } = armar();
    const bloqueadas = await conNegocio(() =>
      servicio.bloquearExistencias(manager, {
        idSucursal: 3,
        idProductos: [9, 2, 9, 5],
        fecha: '2026-11-15',
      }),
    );
    expect(pasos).toEqual([
      'sucursal',
      'crear existencias',
      'existencias FOR UPDATE',
      'productos FOR SHARE',
      'método de valuación',
    ]);
    // Sin repetidos y ordenados, en el INSERT y en las dos lecturas.
    expect(argumentos.insertar).toEqual([1, 3, 5, [2, 5, 9]]);
    expect(argumentos.existencias).toMatchObject({
      order: { idProducto: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(argumentos.productos).toMatchObject({
      order: { idProducto: 'ASC' },
      lock: { mode: 'pessimistic_read' },
    });
    expect(bloqueadas.fecha).toBe('2026-11-15');
    expect([...bloqueadas.porProducto.keys()]).toEqual([2, 5, 9]);
  });

  it('regla de orden (decisión 54): una fecha anterior al último movimiento → 400', async () => {
    const { servicio, manager, conNegocio } = armar();
    await expect(
      conNegocio(() =>
        servicio.bloquearExistencias(manager, {
          idSucursal: 3,
          idProductos: [2],
          fecha: '2026-11-09',
        }),
      ),
    ).rejects.toThrow('ya tiene movimientos con fecha 10/11/2026');
  });

  it('un producto desactivado (decisión 198) → 400', async () => {
    const { servicio, manager, conNegocio } = armar({ inactivo: 5 });
    await expect(
      conNegocio(() =>
        servicio.bloquearExistencias(manager, {
          idSucursal: 3,
          idProductos: [2, 5],
          fecha: '2026-11-15',
        }),
      ),
    ).rejects.toThrow('«P5» está desactivado');
  });

  it('A2: una sucursal de otro negocio → Error sin crear existencias', async () => {
    const { servicio, manager, pasos, conNegocio } = armar({
      sucursalPropia: false,
    });
    await expect(
      conNegocio(() =>
        servicio.bloquearExistencias(manager, {
          idSucursal: 3,
          idProductos: [2],
          fecha: '2026-11-15',
        }),
      ),
    ).rejects.toThrow('no es del negocio');
    expect(pasos).toEqual(['sucursal']);
  });

  it('A2: si no se bloqueó todo lo pedido → Error', async () => {
    const { servicio, manager, conNegocio } = armar({ encontradas: [2] });
    await expect(
      conNegocio(() =>
        servicio.bloquearExistencias(manager, {
          idSucursal: 3,
          idProductos: [2, 5],
          fecha: '2026-11-15',
        }),
      ),
    ).rejects.toThrow('se bloquearon 1');
  });
});

describe('InventarioService.bloquearParaAnular (decisión 55)', () => {
  it('la fecha es el último movimiento si es posterior al original', async () => {
    const { servicio, manager, conNegocio } = armar({ ultimo: '2026-11-20' });
    const bloqueadas = await conNegocio(() =>
      servicio.bloquearParaAnular(manager, {
        idSucursal: 3,
        idProductos: [2],
        fechaOriginal: '2026-11-10',
      }),
    );
    expect(bloqueadas.fecha).toBe('2026-11-20');
  });

  it('otro mes → 400', async () => {
    const { servicio, manager, conNegocio } = armar({ ultimo: '2026-12-01' });
    await expect(
      conNegocio(() =>
        servicio.bloquearParaAnular(manager, {
          idSucursal: 3,
          idProductos: [2],
          fechaOriginal: '2026-11-10',
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('InventarioService.registrarSalida', () => {
  it('sin stock suficiente → 400 con el producto', async () => {
    const { servicio, manager, conNegocio } = armar();
    const bloqueadas = await conNegocio(() =>
      servicio.bloquearExistencias(manager, {
        idSucursal: 3,
        idProductos: [2],
        fecha: '2026-11-15',
      }),
    );
    await expect(
      conNegocio(() =>
        servicio.registrarSalida(manager, bloqueadas, {
          idProducto: 2,
          cantidad: d('2.5'),
          origen: { tipo: 'VENTA_DETALLE', id: 1 },
        }),
      ),
    ).rejects.toThrow('No hay stock suficiente de «P2»: hay 2 y se piden 2,5.');
  });
});

describe('InventarioService.valuarSalida (decisión 200)', () => {
  /** Existencia bloqueada a mano y fakes que no escriben nada real. */
  function armarSalida(
    metodo: 'PPP' | 'PEPS',
    saldo: { cantidad: string; valor: string },
    lotes: { cantidad: string; valor: string }[] = [],
  ) {
    const existencia = {
      idProducto: 2,
      cantidad: d(saldo.cantidad),
      valor: d(saldo.valor),
      costoPromedio: redondearCosto(d(saldo.valor).div(saldo.cantidad)),
      fechaUltimoMovimiento: null,
    } as unknown as Existencia;
    const capas = () =>
      lotes.map((l, i) => ({
        idLote: i + 1,
        costoUnitario: redondearCosto(d(l.valor).div(l.cantidad)),
        cantidadInicial: d(l.cantidad),
        valorInicial: d(l.valor),
        cantidadSaldo: d(l.cantidad),
        valorSaldo: d(l.valor),
      }));
    const negocios = {
      para: () => ({ find: () => Promise.resolve(capas()) }),
    } as unknown as NegocioRepositoryFactory;
    const manager = {
      getRepository: () => ({
        create: (x: object) => x,
        save: (x: object) => Promise.resolve(x),
      }),
    } as unknown as EntityManager;
    const servicio = new InventarioService(
      negocios,
      new RequestContextService(),
    );
    const bloqueadas = marcarBloqueadas({
      metodo,
      idSucursal: 3,
      fecha: '2026-11-15',
      porProducto: new Map([[2, { existencia, nombre: 'P2' }]]),
    });
    return { servicio, manager, bloqueadas };
  }

  it.each([
    [
      'PPP, salida común',
      'PPP',
      { cantidad: '3', valor: '10.00' },
      [],
      '1',
      '3.33',
    ],
    [
      'PPP, tope (196)',
      'PPP',
      { cantidad: '1000', valor: '0.06' },
      [],
      '999',
      '0.06',
    ],
    [
      'PEPS, cruza dos lotes',
      'PEPS',
      { cantidad: '10', valor: '30.01' },
      [
        { cantidad: '3', valor: '10.00' },
        { cantidad: '7', valor: '20.01' },
      ],
      '5',
      '15.72',
    ],
    [
      'PEPS, tope por lote',
      'PEPS',
      { cantidad: '1000', valor: '0.06' },
      [{ cantidad: '1000', valor: '0.06' }],
      '999',
      '0.06',
    ],
  ] as const)(
    '%s: valuar da lo mismo que registrar',
    async (_caso, metodo, saldo, lotes, cantidad, valor) => {
      const valuada = armarSalida(metodo, saldo, [...lotes]);
      const { valor: valuado, costoUnitario } =
        await valuada.servicio.valuarSalida(
          valuada.manager,
          valuada.bloqueadas,
          { idProducto: 2, cantidad: d(cantidad) },
        );
      expect(valuado.toFixed(2)).toBe(valor);
      expect(costoUnitario.equals(redondearCosto(valuado.div(cantidad)))).toBe(
        true,
      );

      const registrada = armarSalida(metodo, saldo, [...lotes]);
      const { valor: registrado } = await registrada.servicio.registrarSalida(
        registrada.manager,
        registrada.bloqueadas,
        {
          idProducto: 2,
          cantidad: d(cantidad),
          valorEsperado: valuado,
          origen: { tipo: 'VENTA_DETALLE', id: 1 },
        },
      );
      expect(registrado.equals(valuado)).toBe(true);
    },
  );

  it('un valorEsperado distinto es un bug: Error', async () => {
    const { servicio, manager, bloqueadas } = armarSalida('PPP', {
      cantidad: '3',
      valor: '10.00',
    });
    await expect(
      servicio.registrarSalida(manager, bloqueadas, {
        idProducto: 2,
        cantidad: d(1),
        valorEsperado: d('3.34'),
        origen: { tipo: 'VENTA_DETALLE', id: 1 },
      }),
    ).rejects.toThrow('su línea dice 3.34');
  });
});

import { BadRequestException } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource, EntityManager } from 'typeorm';
import { Decimal } from 'decimal.js';
import { MENSAJE_ERROR_INTERNO } from '../src/common/filters/excepciones.filter';
import { RequestContextService } from '../src/common/services/request-context.service';
import { redondearCosto } from '../src/common/utils/math.utils';
import { InventarioService } from '../src/inventario/services/inventario.service';
import type { ExistenciasBloqueadas } from '../src/inventario/types/inventario.types';
import { crearApp } from './utils/crear-app';
import { errorApi } from './utils/error-api';
import { limpiarBase } from './utils/limpiar-base';
import { ModuloInventarioPrueba } from './utils/controlador-inventario-prueba';
import {
  filaCompra,
  filaCompraDetalle,
  filaVenta,
  filaVentaDetalle,
  insertar,
  NegocioNucleo,
  prepararNegocioNucleo,
} from './utils/nucleo-de-prueba';
import {
  crearNegocioDePrueba,
  crearUsuarioDePrueba,
} from './utils/usuarios-de-prueba';

type Fila = Record<string, unknown>;

/** `InventarioService` (D7, `architecture.md` §7 Inventario y §9). */
describe('Inventario (e2e)', () => {
  let app: NestExpressApplication;
  let ds: DataSource;
  let a: NegocioNucleo; // PPP
  let p: NegocioNucleo; // PEPS
  let b: NegocioNucleo; // PPP, otro negocio
  const tokens = new Map<number, string>();
  let codigo = 0;

  const http = () => request(app.getHttpServer());
  const post = (n: NegocioNucleo, ruta: string, cuerpo: object) =>
    http()
      .post(`/api/prueba-inventario/${ruta}`)
      .set('Authorization', `Bearer ${tokens.get(n.idNegocio)}`)
      .send(cuerpo);
  const mover = (n: NegocioNucleo, fecha: string, movimientos: object[]) =>
    post(n, 'mover', { fecha, movimientos });
  const anular = (
    n: NegocioNucleo,
    fechaOriginal: string,
    idProductos: number[],
    origenes: object[],
  ) => post(n, 'anular', { fechaOriginal, idProductos, origenes });

  /** Un producto nuevo del negocio, sin movimientos. */
  const nuevoProducto = async (n: NegocioNucleo): Promise<number> => {
    const [{ id_linea: idLinea }] = await ds.query<{ id_linea: number }[]>(
      'SELECT id_linea FROM linea WHERE id_negocio = $1 LIMIT 1',
      [n.idNegocio],
    );
    return insertar(ds, 'producto', {
      id_negocio: n.idNegocio,
      id_linea: idLinea,
      codigo: `K-${++codigo}`,
      nombre: `Producto ${codigo}`,
      precio_venta: 10,
    });
  };
  /** Una línea de compra del producto (origen de una entrada). */
  const lineaCompra = async (
    n: NegocioNucleo,
    idProducto: number,
  ): Promise<number> => {
    const idCompra = await insertar(ds, 'compra', filaCompra(n));
    return insertar(
      ds,
      'compra_detalle',
      filaCompraDetalle(n, idCompra, { id_producto: idProducto }),
    );
  };
  /** Una línea de venta del producto (origen de una salida). */
  const lineaVenta = async (
    n: NegocioNucleo,
    idProducto: number,
  ): Promise<number> => {
    const idVenta = await insertar(ds, 'venta', filaVenta(n));
    return insertar(
      ds,
      'venta_detalle',
      filaVentaDetalle(n, idVenta, { id_producto: idProducto }),
    );
  };
  const entrada = (
    idProducto: number,
    cantidad: string,
    valor: string,
    idCompraDetalle: number,
  ) => ({
    tipo: 'ENTRADA',
    idProducto,
    cantidad,
    valor,
    costoUnitario: redondearCosto(new Decimal(valor).div(cantidad)).toFixed(4),
    origen: { tipo: 'COMPRA_DETALLE', id: idCompraDetalle },
  });
  const salida = (
    idProducto: number,
    cantidad: string,
    idVentaDetalle: number,
  ) => ({
    tipo: 'SALIDA',
    idProducto,
    cantidad,
    origen: { tipo: 'VENTA_DETALLE', id: idVentaDetalle },
  });

  const kardexDe = (idProducto: number) =>
    ds.query<Fila[]>(
      `SELECT tipo, cantidad, valor, saldo_cantidad, saldo_valor, id_lote IS NOT NULL AS con_lote,
              id_kardex_movimiento_revertido IS NOT NULL AS inversa, fecha::text AS fecha
         FROM kardex_movimiento WHERE id_producto = $1 ORDER BY id_kardex_movimiento`,
      [idProducto],
    );
  const existenciaDe = async (idProducto: number) =>
    (
      await ds.query<Fila[]>(
        `SELECT cantidad, valor, costo_promedio, fecha_ultimo_movimiento::text AS ultimo
           FROM existencia WHERE id_producto = $1`,
        [idProducto],
      )
    )[0];
  const lotesDe = (idProducto: number) =>
    ds.query<Fila[]>(
      `SELECT cantidad_inicial, valor_inicial, cantidad_saldo, valor_saldo
         FROM lote WHERE id_producto = $1 ORDER BY id_lote`,
      [idProducto],
    );
  const contar = async (tabla: string, idNegocio: number) =>
    Number(
      (
        await ds.query<{ n: string }[]>(
          `SELECT count(*) AS n FROM ${tabla} WHERE id_negocio = $1`,
          [idNegocio],
        )
      )[0].n,
    );

  beforeAll(async () => {
    app = await crearApp([ModuloInventarioPrueba]);
    ds = app.get(DataSource);
    await limpiarBase(ds);
    const preparar = async (
      nombre: string,
      metodoValuacion: 'PPP' | 'PEPS',
    ): Promise<NegocioNucleo> => {
      const negocio = await crearNegocioDePrueba(ds, nombre, {
        metodoValuacion,
        fechaInicio: '2026-11-01',
      });
      const dueno = await crearUsuarioDePrueba(ds, { negocio });
      const n = await prepararNegocioNucleo(ds, negocio, dueno.idUsuario);
      tokens.set(
        n.idNegocio,
        (
          await http()
            .post('/api/auth/login')
            .send({ usuario: dueno.usuario, clave: dueno.clave })
            .expect(200)
        ).body.token as string,
      );
      return n;
    };
    a = await preparar('Tienda PPP', 'PPP');
    p = await preparar('Tienda PEPS', 'PEPS');
    b = await preparar('Tienda B', 'PPP');
  });

  afterAll(async () => {
    await app.close();
  });

  describe('PPP', () => {
    it('compra, venta y compra: saldos del kardex, promedio en la base y último movimiento', async () => {
      const id = await nuevoProducto(a);
      await mover(a, '2026-11-05', [
        entrada(id, '3', '10.00', await lineaCompra(a, id)),
      ]).expect(201);
      const venta = await mover(a, '2026-11-06', [
        salida(id, '1', await lineaVenta(a, id)),
      ]).expect(201);
      expect(venta.body.valores).toEqual(['3.33']);
      await mover(a, '2026-11-07', [
        entrada(id, '7', '20.01', await lineaCompra(a, id)),
      ]).expect(201);

      expect(await kardexDe(id)).toEqual([
        {
          tipo: 'ENTRADA',
          cantidad: '3.000',
          valor: '10.00',
          saldo_cantidad: '3.000',
          saldo_valor: '10.00',
          con_lote: false,
          inversa: false,
          fecha: '2026-11-05',
        },
        {
          tipo: 'SALIDA',
          cantidad: '1.000',
          valor: '3.33',
          saldo_cantidad: '2.000',
          saldo_valor: '6.67',
          con_lote: false,
          inversa: false,
          fecha: '2026-11-06',
        },
        {
          tipo: 'ENTRADA',
          cantidad: '7.000',
          valor: '20.01',
          saldo_cantidad: '9.000',
          saldo_valor: '26.68',
          con_lote: false,
          inversa: false,
          fecha: '2026-11-07',
        },
      ]);
      expect(await existenciaDe(id)).toEqual({
        cantidad: '9.000',
        valor: '26.68',
        costo_promedio: '2.9644',
        ultimo: '2026-11-07',
      });
    });

    it('regla de orden (decisión 54): una fecha anterior al último → 400; el mismo día pasa', async () => {
      const id = await nuevoProducto(a);
      await mover(a, '2026-11-10', [
        entrada(id, '2', '5.00', await lineaCompra(a, id)),
      ]).expect(201);
      const res = await mover(a, '2026-11-09', [
        salida(id, '1', await lineaVenta(a, id)),
      ]).expect(400);
      expect(res.body.message).toContain(
        'ya tiene movimientos con fecha 10/11/2026; registre esta operación con esa fecha o una posterior',
      );
      await mover(a, '2026-11-10', [
        salida(id, '1', await lineaVenta(a, id)),
      ]).expect(201);
    });

    it('stock insuficiente → 400 y no queda nada', async () => {
      const id = await nuevoProducto(a);
      await mover(a, '2026-11-10', [
        entrada(id, '2', '5.00', await lineaCompra(a, id)),
      ]).expect(201);
      const antes = await kardexDe(id);
      const res = await mover(a, '2026-11-11', [
        salida(id, '2.5', await lineaVenta(a, id)),
      ]).expect(400);
      expect(res.body.message).toMatch(
        /^No hay stock suficiente de «Producto \d+»: hay 2 y se piden 2,5\.$/,
      );
      expect(await kardexDe(id)).toEqual(antes);
      expect((await existenciaDe(id)).ultimo).toBe('2026-11-10');
    });

    it('tope (decisión 196): 1 000 u. por 0,06; salen 999 → 0,06 y queda 1 u. con valor 0', async () => {
      const id = await nuevoProducto(a);
      await mover(a, '2026-11-10', [
        entrada(id, '1000', '0.06', await lineaCompra(a, id)),
      ]).expect(201);
      const res = await mover(a, '2026-11-10', [
        salida(id, '999', await lineaVenta(a, id)),
      ]).expect(201);
      expect(res.body.valores).toEqual(['0.06']);
      expect(await existenciaDe(id)).toMatchObject({
        cantidad: '1.000',
        valor: '0.00',
        costo_promedio: '0.0000',
      });
    });

    it('anulación (decisiones 55, 56 y 194): la entrada con una salida vigente → 400; anulada la salida, se anula y deja 0', async () => {
      const id = await nuevoProducto(a);
      const compra = await lineaCompra(a, id);
      const venta = await lineaVenta(a, id);
      await mover(a, '2026-11-12', [entrada(id, '3', '10.00', compra)]).expect(
        201,
      );
      await mover(a, '2026-11-14', [salida(id, '1', venta)]).expect(201);

      const rechazo = await anular(
        a,
        '2026-11-12',
        [id],
        [{ tipo: 'COMPRA_DETALLE', id: compra }],
      ).expect(400);
      expect(rechazo.body.message).toContain(
        'tuvo salidas después de esta entrada',
      );

      // La salida se anula con la fecha de su último movimiento (el suyo).
      const sinVenta = await anular(
        a,
        '2026-11-14',
        [id],
        [{ tipo: 'VENTA_DETALLE', id: venta }],
      ).expect(201);
      expect(sinVenta.body).toEqual({ fecha: '2026-11-14', valores: ['3.33'] });
      await anular(
        a,
        '2026-11-14',
        [id],
        [{ tipo: 'VENTA_DETALLE', id: venta }],
      ).expect(409);

      // Ya no hay salidas vigentes: la compra se anula con la fecha del último movimiento.
      const sinCompra = await anular(
        a,
        '2026-11-12',
        [id],
        [{ tipo: 'COMPRA_DETALLE', id: compra }],
      ).expect(201);
      expect(sinCompra.body.fecha).toBe('2026-11-14');
      expect(await existenciaDe(id)).toMatchObject({
        cantidad: '0.000',
        valor: '0.00',
      });
      expect(
        (await kardexDe(id)).map((k) => [k.tipo, k.inversa, k.saldo_valor]),
      ).toEqual([
        ['ENTRADA', false, '10.00'],
        ['SALIDA', false, '6.67'],
        ['ENTRADA', true, '10.00'],
        ['SALIDA', true, '0.00'],
      ]);
    });

    it('una anulación que caería en otro mes → 400 con el ajuste de inventario', async () => {
      const id = await nuevoProducto(a);
      const compra = await lineaCompra(a, id);
      await mover(a, '2026-11-20', [entrada(id, '2', '4.00', compra)]).expect(
        201,
      );
      await mover(a, '2026-12-02', [
        entrada(id, '1', '2.00', await lineaCompra(a, id)),
      ]).expect(201);
      const res = await anular(
        a,
        '2026-11-20',
        [id],
        [{ tipo: 'COMPRA_DETALLE', id: compra }],
      ).expect(400);
      expect(res.body.message).toContain('ajuste de inventario');
    });

    it('un producto desactivado (decisión 198) no se mueve ni se anula → 400', async () => {
      const id = await nuevoProducto(a);
      const compra = await lineaCompra(a, id);
      await mover(a, '2026-11-10', [entrada(id, '1', '1.00', compra)]).expect(
        201,
      );
      await ds.query(
        'UPDATE producto SET id_estado = 0 WHERE id_producto = $1',
        [id],
      );
      const res = await mover(a, '2026-11-10', [
        salida(id, '1', await lineaVenta(a, id)),
      ]).expect(400);
      expect(res.body.message).toContain('está desactivado');
      await anular(
        a,
        '2026-11-10',
        [id],
        [{ tipo: 'COMPRA_DETALLE', id: compra }],
      ).expect(400);
    });

    it('dos salidas a la vez de la última unidad: la segunda espera el FOR UPDATE y responde 400', async () => {
      const id = await nuevoProducto(a);
      await mover(a, '2026-11-10', [
        entrada(id, '1', '3.00', await lineaCompra(a, id)),
      ]).expect(201);
      const [venta1, venta2] = [
        await lineaVenta(a, id),
        await lineaVenta(a, id),
      ];
      const servicio = app.get(InventarioService);
      const contexto = app.get(RequestContextService);
      const sesion = { idUsuario: a.idUsuario, idNegocio: a.idNegocio };
      const bloquear = (manager: EntityManager) =>
        contexto.ejecutarConContexto(sesion, () =>
          servicio.bloquearExistencias(manager, {
            idSucursal: a.idSucursal,
            idProductos: [id],
            fecha: '2026-11-10',
          }),
        );
      const vender = (
        manager: EntityManager,
        bloqueadas: ExistenciasBloqueadas,
        idDetalle: number,
      ) =>
        contexto.ejecutarConContexto(sesion, () =>
          servicio.registrarSalida(manager, bloqueadas, {
            idProducto: id,
            cantidad: new Decimal(1),
            origen: { tipo: 'VENTA_DETALLE', id: idDetalle },
          }),
        );
      const primera = ds.createQueryRunner();
      const segunda = ds.createQueryRunner();
      await primera.connect();
      await segunda.connect();
      await primera.startTransaction();
      await segunda.startTransaction();
      try {
        // La primera solo bloquea (aún no escribe): lo único que frena a la segunda es el
        // FOR UPDATE de la existencia. Si la primera ya hubiera escrito, el INSERT … ON CONFLICT
        // de la segunda también esperaría y ocultaría la falta del bloqueo.
        const bloqueadas1 = await bloquear(primera.manager);
        const resultado = bloquear(segunda.manager)
          .then((bloqueadas2) => vender(segunda.manager, bloqueadas2, venta2))
          .then(
            () => null,
            (error: unknown) => error,
          );
        let esperando = false;
        for (let i = 0; i < 30 && !esperando; i++) {
          const [{ n }] = await ds.query<{ n: string }[]>(
            `SELECT count(*) AS n FROM pg_stat_activity
              WHERE datname = current_database() AND wait_event_type = 'Lock'`,
          );
          esperando = Number(n) > 0;
          if (!esperando) await new Promise((listo) => setTimeout(listo, 100));
        }
        expect(esperando).toBe(true);
        await vender(primera.manager, bloqueadas1, venta1);
        await primera.commitTransaction();
        const error = await resultado;
        expect(error).toBeInstanceOf(BadRequestException);
        expect((error as Error).message).toContain('No hay stock suficiente');
      } finally {
        for (const runner of [primera, segunda]) {
          if (runner.isTransactionActive) await runner.rollbackTransaction();
          await runner.release();
        }
      }
      expect(await existenciaDe(id)).toMatchObject({
        cantidad: '0.000',
        valor: '0.00',
      });
    });
  });

  describe('PEPS', () => {
    it('dos compras y una venta que cruza los dos lotes; anular la venta repone los lotes exactos', async () => {
      const id = await nuevoProducto(p);
      const compra1 = await lineaCompra(p, id);
      const compra2 = await lineaCompra(p, id);
      const venta = await lineaVenta(p, id);
      await mover(p, '2026-11-05', [entrada(id, '3', '10.00', compra1)]).expect(
        201,
      );
      await mover(p, '2026-11-06', [entrada(id, '7', '20.01', compra2)]).expect(
        201,
      );
      const res = await mover(p, '2026-11-07', [salida(id, '5', venta)]).expect(
        201,
      );
      // 3 que agotan el lote 1 (10,00) y 2 del lote 2 (2 × 2,8586 = 5,7172 → 5,72).
      expect(res.body.valores).toEqual(['15.72']);
      expect(
        (await kardexDe(id))
          .slice(2)
          .map((k) => [k.tipo, k.cantidad, k.valor, k.saldo_valor, k.con_lote]),
      ).toEqual([
        ['SALIDA', '3.000', '10.00', '20.01', true],
        ['SALIDA', '2.000', '5.72', '14.29', true],
      ]);
      expect(await lotesDe(id)).toEqual([
        {
          cantidad_inicial: '3.000',
          valor_inicial: '10.00',
          cantidad_saldo: '0.000',
          valor_saldo: '0.00',
        },
        {
          cantidad_inicial: '7.000',
          valor_inicial: '20.01',
          cantidad_saldo: '5.000',
          valor_saldo: '14.29',
        },
      ]);

      await anular(
        p,
        '2026-11-07',
        [id],
        [{ tipo: 'VENTA_DETALLE', id: venta }],
      ).expect(201);
      expect(
        (await lotesDe(id)).map((l) => [l.cantidad_saldo, l.valor_saldo]),
      ).toEqual([
        ['3.000', '10.00'],
        ['7.000', '20.01'],
      ]);
      expect(await existenciaDe(id)).toMatchObject({
        cantidad: '10.000',
        valor: '30.01',
      });

      // Una compra sin consumir se anula y su lote queda en 0.
      await anular(
        p,
        '2026-11-06',
        [id],
        [{ tipo: 'COMPRA_DETALLE', id: compra2 }],
      ).expect(201);
      expect((await lotesDe(id))[1]).toMatchObject({
        cantidad_saldo: '0.000',
        valor_saldo: '0.00',
      });
      expect(await existenciaDe(id)).toMatchObject({
        cantidad: '3.000',
        valor: '10.00',
      });
    });

    it('una compra con su lote consumido no se anula → 400', async () => {
      const id = await nuevoProducto(p);
      const compra = await lineaCompra(p, id);
      await mover(p, '2026-11-08', [entrada(id, '2', '3.00', compra)]).expect(
        201,
      );
      await mover(p, '2026-11-08', [
        salida(id, '1', await lineaVenta(p, id)),
      ]).expect(201);
      const res = await anular(
        p,
        '2026-11-08',
        [id],
        [{ tipo: 'COMPRA_DETALLE', id: compra }],
      ).expect(400);
      expect(res.body.message).toContain(
        'tuvo salidas después de esta entrada',
      );
    });
  });

  describe('aislamiento A/B', () => {
    it('A con un producto de B en su sucursal → 409 (FK compuesta) y no queda nada', async () => {
      const idB = await nuevoProducto(b);
      const antes = await contar('existencia', a.idNegocio);
      await mover(a, '2026-11-10', [
        entrada(idB, '1', '1.00', await lineaCompra(a, a.idProducto)),
      ]).expect(409);
      expect(await contar('existencia', a.idNegocio)).toBe(antes);
    });

    it('A2: A con el producto y la sucursal de B, cuando B ya tiene esa existencia → 500 y no queda nada', async () => {
      const idB = await nuevoProducto(b);
      await mover(b, '2026-11-10', [
        entrada(idB, '2', '2.00', await lineaCompra(b, idB)),
      ]).expect(201);
      const antesA = await contar('kardex_movimiento', a.idNegocio);
      const antesB = await existenciaDe(idB);
      const res = await post(a, 'mover', {
        idSucursal: b.idSucursal,
        fecha: '2026-11-11',
        movimientos: [salida(idB, '1', await lineaVenta(a, a.idProducto))],
      }).expect(500);
      expect(res.body).toEqual(
        errorApi({
          statusCode: 500,
          message: MENSAJE_ERROR_INTERNO,
          error: 'Internal Server Error',
        }),
      );
      expect(await contar('kardex_movimiento', a.idNegocio)).toBe(antesA);
      expect(await existenciaDe(idB)).toEqual(antesB);
    });
  });
});

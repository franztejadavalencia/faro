import { BadRequestException } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource, QueryRunner } from 'typeorm';
import { CierreService } from '../src/cierre/services/cierre.service';
import { RelojFijo } from '../src/common/reloj/reloj-fijo';
import { RequestContextService } from '../src/common/services/request-context.service';
import { Negocio } from '../src/plataforma/entities/negocio.entity';
import { crearApp } from './utils/crear-app';
import { limpiarBase } from './utils/limpiar-base';
import {
  filaGasto,
  insertar,
  NegocioNucleo,
  prepararNegocioNucleo,
} from './utils/nucleo-de-prueba';
import {
  crearNegocioDePrueba,
  crearUsuarioDePrueba,
} from './utils/usuarios-de-prueba';

type Fila = Record<string, unknown>;
type Linea = Record<string, unknown>;
const HOY = '2026-12-20';

/** Cierre y reapertura de mes con la foto del estado de resultados (D13, spec §4.9). */
describe('Cierre de mes (e2e)', () => {
  let app: NestExpressApplication;
  let ds: DataSource;
  const tokens = new Map<number, string>();
  let codigo = 0;
  let numeroManual = 9000;

  const http = () => request(app.getHttpServer());
  const como = (token: string) => ({ Authorization: `Bearer ${token}` });
  const tk = (n: NegocioNucleo) => tokens.get(n.idNegocio)!;
  const login = async (u: { usuario: string; clave: string }) =>
    (
      await http()
        .post('/api/auth/login')
        .send({ usuario: u.usuario, clave: u.clave })
        .expect(200)
    ).body.token as string;
  const post = (n: NegocioNucleo, ruta: string, cuerpo: Fila) =>
    http()
      .post(`/api/${ruta}`)
      .set(como(tk(n)))
      .send(cuerpo);
  const crear = async (n: NegocioNucleo, ruta: string, cuerpo: Fila) =>
    (await post(n, ruta, cuerpo).expect(201)).body as Fila;
  const cerrar = (n: NegocioNucleo, mes: string, token = tk(n)) =>
    http().post('/api/cierre/cerrar').set(como(token)).send({ mes });
  const reabrir = (n: NegocioNucleo, mes: string, motivo = 'Falta un gasto') =>
    http()
      .post('/api/cierre/reabrir')
      .set(como(tk(n)))
      .send({ mes, motivo });
  const meses = async (n: NegocioNucleo) =>
    (
      await http()
        .get('/api/cierre')
        .set(como(tk(n)))
        .expect(200)
    ).body as Fila[];

  const lineaNueva = (n: NegocioNucleo, nombre: string) =>
    insertar(ds, 'linea', { id_negocio: n.idNegocio, nombre });
  const producto = async (n: NegocioNucleo, idLinea?: number) => {
    const linea =
      idLinea ??
      (
        await ds.query<{ id_linea: number }[]>(
          'SELECT id_linea FROM linea WHERE id_negocio = $1 ORDER BY id_linea LIMIT 1',
          [n.idNegocio],
        )
      )[0].id_linea;
    return insertar(ds, 'producto', {
      id_negocio: n.idNegocio,
      id_linea: linea,
      codigo: `C-${++codigo}`,
      nombre: `Producto ${codigo}`,
      precio_venta: 10,
    });
  };
  const inicial = (n: NegocioNucleo, lineas: Linea[]) =>
    crear(n, 'ajustes-inventario', {
      tipo: 'INICIAL',
      motivo: 'Inventario inicial',
      lineas,
    });
  const vender = (n: NegocioNucleo, fecha: string, lineas: Linea[]) =>
    crear(n, 'ventas', { fecha, medioPago: 'EFECTIVO', lineas });
  const gastar = (n: NegocioNucleo, fecha: string, monto: string) =>
    crear(n, 'gastos', {
      fecha,
      idCategoriaGasto: n.idCategoriaGasto,
      descripcion: `Gasto del ${fecha}`,
      monto,
      conFactura: false,
      medioPago: 'EFECTIVO',
    });
  const preparar = async (nombre: string, fechaInicio = '2026-11-01') => {
    const negocio = await crearNegocioDePrueba(ds, nombre, { fechaInicio });
    const dueno = await crearUsuarioDePrueba(ds, { negocio });
    const n = await prepararNegocioNucleo(ds, negocio, dueno.idUsuario);
    tokens.set(n.idNegocio, await login(dueno));
    return { n, negocio };
  };
  const fotoDe = async (n: NegocioNucleo, anio: number, mes: number) => {
    const [cabecera] = await ds.query<Fila[]>(
      `SELECT r.criterio_prorrateo, r.gasto_total, r.gasto_sin_asignar
         FROM resultado_mensual r JOIN periodo p ON p.id_periodo = r.id_periodo
        WHERE r.id_negocio = $1 AND p.anio = $2 AND p.mes = $3`,
      [n.idNegocio, anio, mes],
    );
    const productos = await ds.query<Fila[]>(
      `SELECT r.id_producto, r.id_linea, r.unidades, r.venta_neta, r.costo_venta,
              r.perdida_inventario, r.margen_contribucion, r.gasto_asignado, r.utilidad_neta
         FROM resultado_mensual_producto r JOIN periodo p ON p.id_periodo = r.id_periodo
        WHERE r.id_negocio = $1 AND p.anio = $2 AND p.mes = $3 ORDER BY r.id_producto`,
      [n.idNegocio, anio, mes],
    );
    return { cabecera: cabecera ?? null, productos };
  };
  const estadoDe = async (n: NegocioNucleo, anio: number, mes: number) =>
    (
      await ds.query<{ estado: string }[]>(
        'SELECT estado FROM periodo WHERE id_negocio = $1 AND anio = $2 AND mes = $3',
        [n.idNegocio, anio, mes],
      )
    )[0]?.estado ?? null;
  const bitacora = (n: NegocioNucleo, evento: string) =>
    ds.query<{ detalle: Fila }[]>(
      'SELECT detalle FROM bitacora WHERE id_negocio = $1 AND evento = $2 ORDER BY id_bitacora',
      [n.idNegocio, evento],
    );
  /** Un asiento MANUAL por SQL (Inventario [p] / Capital), en su transacción (cuadre diferido). */
  const descuadrar = (n: NegocioNucleo, idProducto: number, fecha: string) =>
    ds.transaction(async (m) => {
      const idAsiento = await insertar(m, 'asiento', {
        id_negocio: n.idNegocio,
        numero: ++numeroManual,
        fecha,
        glosa: 'Asiento manual de prueba',
        tipo: 'MANUAL',
      });
      for (const [codigoSistema, debe, haber, id] of [
        ['INVENTARIO', 5, 0, idProducto],
        ['CAPITAL', 0, 5, null],
      ] as const) {
        await insertar(m, 'asiento_detalle', {
          id_negocio: n.idNegocio,
          id_asiento: idAsiento,
          id_cuenta: n.cuentas[codigoSistema].idCuenta,
          usa_auxiliar_producto: id !== null,
          id_producto: id,
          debe,
          haber,
        });
      }
    });
  /** Espera hasta que `cuantas` conexiones esperen un bloqueo. */
  const esperarBloqueadas = async (cuantas: number) => {
    let esperando = 0;
    for (let i = 0; i < 50 && esperando < cuantas; i++) {
      const [{ n }] = await ds.query<{ n: string }[]>(
        `SELECT count(*) AS n FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'`,
      );
      esperando = Number(n);
      if (esperando < cuantas)
        await new Promise((listo) => setTimeout(listo, 100));
    }
    return esperando;
  };

  beforeAll(async () => {
    app = await crearApp([], { reloj: new RelojFijo(HOY) });
    ds = app.get(DataSource);
    await limpiarBase(ds);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('en orden desde fecha_inicio, también los meses vacíos (decisión 140)', () => {
    let a: NegocioNucleo;
    let negocioA: Negocio;
    let p1: number;
    let p2: number;
    let p3: number;
    let ventaNoviembre: Fila;

    beforeAll(async () => {
      ({ n: a, negocio: negocioA } = await preparar('Tienda A', '2026-09-01'));
      [p1, p2, p3] = [await producto(a), await producto(a), await producto(a)];
      await inicial(a, [
        { idProducto: p1, cantidad: '50', costoUnitario: '6' },
        { idProducto: p2, cantidad: '50', costoUnitario: '3' },
        { idProducto: p3, cantidad: '10', costoUnitario: '2' },
      ]);
      await vender(a, '2026-09-15', [
        { idProducto: p1, cantidad: '2', importe: '20' },
      ]);
      await gastar(a, '2026-09-20', '30');
      // Octubre: nada (sin fila de periodo).
      ventaNoviembre = await vender(a, '2026-11-10', [
        { idProducto: p1, cantidad: '3', importe: '40' },
        { idProducto: p2, cantidad: '6', importe: '20' },
      ]);
      await crear(a, 'ajustes-inventario', {
        tipo: 'MERMA',
        fecha: '2026-11-12',
        motivo: 'Rotura',
        lineas: [{ idProducto: p3, cantidad: '1' }],
      });
      await gastar(a, '2026-11-15', '100');
      await gastar(a, '2026-11-16', '20.01');
    });

    it('GET /api/cierre: los meses desde fecha_inicio, el siguiente a cerrar y los sin movimientos', async () => {
      expect(
        (await meses(a)).map((m) => [m.mes, m.estado, m.cerrable, m.reabrible]),
      ).toEqual([
        ['2026-09', 'ABIERTO', true, false],
        ['2026-10', 'SIN_MOVIMIENTOS', false, false],
        ['2026-11', 'ABIERTO', false, false],
        ['2026-12', 'SIN_MOVIMIENTOS', false, false],
      ]);
    });

    it('sin el anterior cerrado → 400; el mes en curso → 400 (decisión 216)', async () => {
      const sinAnterior = await cerrar(a, '2026-10').expect(400);
      expect(sinAnterior.body.message).toBe(
        'Cierre primero 09/2026: los meses se cierran en orden.',
      );
      const enCurso = await cerrar(a, '2026-12').expect(400);
      expect(enCurso.body.message).toBe('El mes 12/2026 todavía no terminó.');
      await cerrar(a, '2026-08').expect(400);
      await cerrar(a, '2026-9').expect(400);
    });

    it('cierra septiembre, octubre (vacío, sin fila) y noviembre en orden', async () => {
      const septiembre = await cerrar(a, '2026-09').expect(200);
      expect(septiembre.body).toMatchObject({
        periodo: { mes: '2026-09', estado: 'CERRADO', reabrible: true },
        resumen: {
          criterio: 'PORCENTAJE_VENTAS',
          gastoTotal: '30.00',
          gastoSinAsignar: '0.00',
          cantidadProductos: 1,
        },
      });
      expect((await cerrar(a, '2026-09').expect(400)).body.message).toBe(
        'El mes 09/2026 ya está cerrado.',
      );
      expect(await estadoDe(a, 2026, 10)).toBeNull();
      const octubre = await cerrar(a, '2026-10').expect(200);
      expect(octubre.body.resumen).toMatchObject({
        gastoTotal: '0.00',
        cantidadProductos: 0,
      });
      expect(await estadoDe(a, 2026, 10)).toBe('CERRADO');
      expect(await fotoDe(a, 2026, 10)).toEqual({
        cabecera: {
          criterio_prorrateo: 'PORCENTAJE_VENTAS',
          gasto_total: '0.00',
          gasto_sin_asignar: '0.00',
        },
        productos: [],
      });
    });

    it('noviembre: la foto por producto es la del cuadre, con G por % de ventas y Σ UN = Σ MC − G', async () => {
      const cuadre = (
        await http()
          .get('/api/contabilidad/cuadre?mes=2026-11')
          .set(como(tk(a)))
          .expect(200)
      ).body as { porProducto: (Fila & { producto: Fila })[]; gastos: string };
      const res = await cerrar(a, '2026-11').expect(200);
      expect(res.body.resumen.gastoTotal).toBe('120.01');
      const { cabecera, productos } = await fotoDe(a, 2026, 11);
      expect(cabecera).toMatchObject({
        criterio_prorrateo: 'PORCENTAJE_VENTAS',
        gasto_total: cuadre.gastos,
        gasto_sin_asignar: '0.00',
      });
      expect(productos.map((p) => p.id_producto)).toEqual([p1, p2, p3]);
      for (const c of cuadre.porProducto) {
        expect(
          productos.find((p) => p.id_producto === c.producto.idProducto),
        ).toMatchObject({
          venta_neta: c.ventaNeta,
          costo_venta: c.costoVenta,
          perdida_inventario: c.perdidaInventario,
          margen_contribucion: c.margenContribucion,
        });
      }
      // VN 33,60 y 16,80 (40 y 20 × 0,84): G_i = 120,01 × VN_i / 50,40.
      expect(
        productos.map((p) => [p.unidades, p.venta_neta, p.gasto_asignado]),
      ).toEqual([
        ['3.000', '33.60', '80.01'],
        ['6.000', '16.80', '40.00'],
        ['0.000', '0.00', '0.00'],
      ]);
      expect(productos[2].utilidad_neta).toBe(productos[2].margen_contribucion);
      const suma = (k: string) =>
        productos.reduce((s, p) => s + Number(p[k]), 0).toFixed(2);
      expect((Number(suma('margen_contribucion')) - 120.01).toFixed(2)).toBe(
        suma('utilidad_neta'),
      );
      const [registro] = (await bitacora(a, 'CIERRE_MES')).slice(-1);
      expect(registro.detalle).toEqual({
        mes: '2026-11',
        criterio: 'PORCENTAJE_VENTAS',
        gastoTotal: '120.01',
        gastoSinAsignar: '0.00',
      });
      expect(ventaNoviembre.idVenta).toBeDefined();
    });

    it('un mes cerrado no admite registros ni anulaciones con su fecha', async () => {
      const rechazos = [
        await post(a, 'ventas', {
          fecha: '2026-11-25',
          medioPago: 'EFECTIVO',
          lineas: [{ idProducto: p1, cantidad: '1', importe: '10' }],
        }),
        await post(a, 'compras', {
          fecha: '2026-11-25',
          conFactura: false,
          medioPago: 'EFECTIVO',
          lineas: [{ idProducto: p1, cantidad: '1', importe: '5' }],
        }),
        await post(a, 'gastos', {
          fecha: '2026-11-25',
          idCategoriaGasto: a.idCategoriaGasto,
          descripcion: 'Tarde',
          monto: '5',
          conFactura: false,
          medioPago: 'EFECTIVO',
        }),
        await post(a, 'ajustes-inventario', {
          tipo: 'MERMA',
          fecha: '2026-11-25',
          motivo: 'Tarde',
          lineas: [{ idProducto: p2, cantidad: '1' }],
        }),
        await post(a, `ventas/${String(ventaNoviembre.idVenta)}/anular`, {
          motivo: 'Tarde',
        }),
      ];
      for (const r of rechazos) {
        expect(r.status).toBe(400);
        expect(r.body.message).toContain('está cerrado');
      }
    });

    it('reapertura: solo el último; borra la foto, deja registrar y volver a cerrar con la configuración vigente', async () => {
      const anterior = await reabrir(a, '2026-10').expect(400);
      expect(anterior.body.message).toBe(
        'Solo se reabre el último mes cerrado: reabra primero 11/2026.',
      );
      await reabrir(a, '2026-12').expect(400);
      const res = await reabrir(a, '2026-11').expect(200);
      expect(res.body).toMatchObject({
        periodo: {
          mes: '2026-11',
          estado: 'ABIERTO',
          motivoReapertura: 'Falta un gasto',
          cerrable: true,
        },
        resumen: null,
      });
      expect(await fotoDe(a, 2026, 11)).toEqual({
        cabecera: null,
        productos: [],
      });
      const [registro] = (await bitacora(a, 'REAPERTURA_MES')).slice(-1);
      expect(registro.detalle).toEqual({
        mes: '2026-11',
        motivo: 'Falta un gasto',
      });
      await gastar(a, '2026-11-28', '9.99');
      await http()
        .patch('/api/negocio')
        .set(como(tk(a)))
        .send({ criterioProrrateo: 'UNIDADES' })
        .expect(200);
      await cerrar(a, '2026-11').expect(200);
      const { cabecera, productos } = await fotoDe(a, 2026, 11);
      expect(cabecera).toMatchObject({
        criterio_prorrateo: 'UNIDADES',
        gasto_total: '130.00',
      });
      // 130 × 3/9 y 130 × 6/9.
      expect(productos.map((p) => p.gasto_asignado)).toEqual([
        '43.33',
        '86.67',
        '0.00',
      ]);
    });

    it('el Empleado no ve, no cierra ni reabre (403)', async () => {
      const empleado = await login(
        await crearUsuarioDePrueba(ds, { negocio: negocioA, rol: 'EMPLEADO' }),
      );
      await http().get('/api/cierre').set(como(empleado)).expect(403);
      await cerrar(a, '2026-11', empleado).expect(403);
      await http()
        .post('/api/cierre/reabrir')
        .set(como(empleado))
        .send({ mes: '2026-11', motivo: 'x' })
        .expect(403);
    });
  });

  describe('prorrateo y cuadre', () => {
    it('mes sin ventas: todo G sin asignar', async () => {
      const { n: d } = await preparar('Tienda D');
      const id = await producto(d);
      await inicial(d, [{ idProducto: id, cantidad: '3', costoUnitario: '2' }]);
      await gastar(d, '2026-11-10', '45.50');
      const res = await cerrar(d, '2026-11').expect(200);
      expect(res.body.resumen).toMatchObject({
        gastoTotal: '45.50',
        gastoSinAsignar: '45.50',
        cantidadProductos: 0,
      });
    });

    it('MANUAL_LINEA: sin porcentajes completos → 400; con 70/30, la línea sin ventas queda sin asignar y la bitácora guarda los porcentajes', async () => {
      const { n: c } = await preparar('Tienda C');
      const [l1, l2] = [
        await lineaNueva(c, 'Bebidas'),
        await lineaNueva(c, 'Limpieza'),
      ];
      const conVentas = await producto(c, l1);
      const sinVentas = await producto(c, l2);
      await inicial(c, [
        { idProducto: conVentas, cantidad: '10', costoUnitario: '1' },
        { idProducto: sinVentas, cantidad: '10', costoUnitario: '1' },
      ]);
      await vender(c, '2026-11-05', [
        { idProducto: conVentas, cantidad: '1', importe: '10' },
      ]);
      await gastar(c, '2026-11-06', '100');
      await http()
        .patch('/api/negocio')
        .set(como(tk(c)))
        .send({ criterioProrrateo: 'MANUAL_LINEA' })
        .expect(200);
      const incompleto = await cerrar(c, '2026-11').expect(400);
      expect(incompleto.body.message).toContain('no está completo');
      expect(await estadoDe(c, 2026, 11)).toBe('ABIERTO');
      await http()
        .put('/api/negocio/prorrateo-lineas')
        .set(como(tk(c)))
        .send({
          porcentajes: [
            { idLinea: l1, porcentaje: '70' },
            { idLinea: l2, porcentaje: '30' },
          ],
        })
        .expect(200);
      const res = await cerrar(c, '2026-11').expect(200);
      expect(res.body.resumen).toMatchObject({
        criterio: 'MANUAL_LINEA',
        gastoTotal: '100.00',
        gastoSinAsignar: '30.00',
      });
      const { productos } = await fotoDe(c, 2026, 11);
      expect(productos.find((p) => p.id_producto === conVentas)).toMatchObject({
        id_linea: l1,
        gasto_asignado: '70.00',
      });
      const [registro] = await bitacora(c, 'CIERRE_MES');
      expect(registro.detalle).toMatchObject({
        criterio: 'MANUAL_LINEA',
        gastoSinAsignar: '30.00',
        porcentajes: [
          { idLinea: l1, porcentaje: '70.00' },
          { idLinea: l2, porcentaje: '30.00' },
        ],
      });
    });

    it('no cuadra (un asiento manual por SQL) → 400 con la igualdad que falla, y nada cambia', async () => {
      const { n: e } = await preparar('Tienda E');
      const id = await producto(e);
      await inicial(e, [{ idProducto: id, cantidad: '3', costoUnitario: '2' }]);
      await descuadrar(e, id, '2026-11-20');
      const res = await cerrar(e, '2026-11').expect(400);
      expect(res.body.message).toContain('no cuadra el inventario');
      expect(await estadoDe(e, 2026, 11)).toBe('ABIERTO');
      expect(await fotoDe(e, 2026, 11)).toEqual({
        cabecera: null,
        productos: [],
      });
    });
  });

  describe('concurrencia (§9, decisión 219)', () => {
    const conSesion = <T>(n: NegocioNucleo, fn: () => Promise<T>) =>
      app
        .get(RequestContextService)
        .ejecutarConContexto(
          { idUsuario: n.idUsuario, idNegocio: n.idNegocio },
          fn,
        );

    /** Retiene una fila de `periodo` con el bloqueo dado y lanza las operaciones a la vez. */
    const conPeriodoRetenido = async <T>(
      n: NegocioNucleo,
      anio: number,
      mes: number,
      bloqueo: 'FOR UPDATE' | 'FOR SHARE',
      operaciones: (() => Promise<T>)[],
      mientras: (retiene: QueryRunner) => Promise<void> = async () => {},
    ) => {
      const retiene = ds.createQueryRunner();
      await retiene.connect();
      await retiene.startTransaction();
      try {
        await retiene.query(
          `SELECT 1 FROM periodo WHERE id_negocio = $1 AND anio = $2 AND mes = $3 ${bloqueo}`,
          [n.idNegocio, anio, mes],
        );
        const todas = Promise.allSettled(operaciones.map((o) => o()));
        expect(await esperarBloqueadas(operaciones.length)).toBe(
          operaciones.length,
        );
        await mientras(retiene);
        await retiene.commitTransaction();
        return await todas;
      } finally {
        if (retiene.isTransactionActive) await retiene.rollbackTransaction();
        await retiene.release();
      }
    };

    it('dos cierres a la vez del mismo mes: uno cierra y el otro → 400', async () => {
      const { n: f } = await preparar('Tienda F');
      await gastar(f, '2026-11-03', '10');
      const servicio = app.get(CierreService);
      const cerrarDirecto = () =>
        conSesion(f, () => servicio.cerrar({ mes: '2026-11' }));
      const resultados = await conPeriodoRetenido(f, 2026, 11, 'FOR UPDATE', [
        cerrarDirecto,
        cerrarDirecto,
      ]);
      expect(resultados.map((r) => r.status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      const rechazo = resultados.find(
        (r) => r.status === 'rejected',
      ) as PromiseRejectedResult;
      expect(rechazo.reason).toBeInstanceOf(BadRequestException);
      expect(
        Number(
          (
            await ds.query<{ n: string }[]>(
              'SELECT count(*) AS n FROM resultado_mensual WHERE id_negocio = $1',
              [f.idNegocio],
            )
          )[0].n,
        ),
      ).toBe(1);
    });

    it('A1: cerrar M y reabrir M−1 a la vez: una termina y la otra → 400; nunca M−1 abierto con M cerrado', async () => {
      const { n: g } = await preparar('Tienda G', '2026-10-01');
      await gastar(g, '2026-10-03', '10');
      await gastar(g, '2026-11-03', '10');
      await cerrar(g, '2026-10').expect(200);
      const servicio = app.get(CierreService);
      const resultados = await conPeriodoRetenido(g, 2026, 10, 'FOR UPDATE', [
        () => conSesion(g, () => servicio.cerrar({ mes: '2026-11' })),
        () =>
          conSesion(g, () =>
            servicio.reabrir({ mes: '2026-10', motivo: 'A la vez' }),
          ),
      ]);
      expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(
        1,
      );
      const rechazo = resultados.find(
        (r) => r.status === 'rejected',
      ) as PromiseRejectedResult;
      expect(rechazo.reason).toBeInstanceOf(BadRequestException);
      const [octubre, noviembre] = [
        await estadoDe(g, 2026, 10),
        await estadoDe(g, 2026, 11),
      ];
      expect(octubre === 'ABIERTO' && noviembre === 'CERRADO').toBe(false);
    });

    it('un documento en curso del mes: el cierre espera su COMMIT y lo incluye en la foto', async () => {
      const { n: h } = await preparar('Tienda H');
      await gastar(h, '2026-11-03', '10');
      const servicio = app.get(CierreService);
      const [cierre] = await conPeriodoRetenido(
        h,
        2026,
        11,
        'FOR SHARE',
        [() => conSesion(h, () => servicio.cerrar({ mes: '2026-11' }))],
        // El «documento»: un gasto de 5 con su asiento, en la transacción que retiene el periodo.
        async (retiene) => {
          const [{ id_cuenta: idCuentaGasto }] = await retiene.manager.query<
            { id_cuenta: number }[]
          >(
            'SELECT id_cuenta FROM categoria_gasto WHERE id_categoria_gasto = $1',
            [h.idCategoriaGasto],
          );
          const idGasto = await insertar(
            retiene.manager,
            'gasto',
            filaGasto(h, {
              numero: 9500,
              fecha: '2026-11-20',
              bruto: 5,
              neto: 5,
            }),
          );
          const idAsiento = await insertar(retiene.manager, 'asiento', {
            id_negocio: h.idNegocio,
            numero: 9500,
            fecha: '2026-11-20',
            glosa: 'Gasto en curso',
            tipo: 'AUTOMATICO',
            id_gasto: idGasto,
          });
          for (const [idCuenta, debe, haber] of [
            [idCuentaGasto, 5, 0],
            [h.cuentas.CAJA.idCuenta, 0, 5],
          ]) {
            await insertar(retiene.manager, 'asiento_detalle', {
              id_negocio: h.idNegocio,
              id_asiento: idAsiento,
              id_cuenta: idCuenta,
              usa_auxiliar_producto: false,
              id_producto: null,
              debe,
              haber,
            });
          }
        },
      );
      expect(cierre.status).toBe('fulfilled');
      expect((await fotoDe(h, 2026, 11)).cabecera).toMatchObject({
        gasto_total: '15.00',
      });
    });
  });

  describe('aislamiento A/B', () => {
    it('cerrar y reabrir usan el negocio de la sesión', async () => {
      const { n: x } = await preparar('Tienda X');
      const { n: y } = await preparar('Tienda Y');
      await cerrar(x, '2026-11').expect(200);
      expect(await estadoDe(y, 2026, 11)).toBe('ABIERTO');
      await reabrir(y, '2026-11').expect(400);
      expect(await estadoDe(x, 2026, 11)).toBe('CERRADO');
      expect((await meses(y)).map((m) => m.estado)).toEqual([
        'ABIERTO',
        'SIN_MOVIMIENTOS',
      ]);
    });
  });
});

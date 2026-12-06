import { randomUUID } from 'crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { RelojFijo } from '../src/common/reloj/reloj-fijo';
import { Negocio } from '../src/plataforma/entities/negocio.entity';
import { crearApp } from './utils/crear-app';
import { limpiarBase } from './utils/limpiar-base';
import {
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
const INICIO = '2026-11-01';
const HOY = '2026-12-20';

/** Libro diario, libro mayor y control de cuadre (D12, spec §4.8 y §5.10). */
describe('Contabilidad: libros y cuadre (e2e)', () => {
  let app: NestExpressApplication;
  let ds: DataSource;
  const reloj = new RelojFijo(HOY);
  let a: NegocioNucleo; // General, PPP: todo el escenario
  let p: NegocioNucleo; // Simplificado, PEPS
  let b: NegocioNucleo;
  let negocioA: Negocio;
  let tokenEmpleadoA: string;
  const tokens = new Map<number, string>();
  let codigo = 0;
  // Productos de A.
  let p1: number;
  let p2: number;
  let p3: number;
  let p4: number;
  // Lo que se compara con el cuadre de noviembre.
  let ventaNoviembre: Fila;
  let mermaNoviembre: Fila;
  let gastoAnterior: Fila;
  let ventaAnulada: Fila;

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
  const post = async (n: NegocioNucleo, ruta: string, cuerpo: Fila) =>
    (
      await http()
        .post(`/api/${ruta}`)
        .set(como(tk(n)))
        .send(cuerpo)
        .expect(201)
    ).body as Fila;
  const get = (n: NegocioNucleo, ruta: string, token = tk(n)) =>
    http().get(`/api/${ruta}`).set(como(token));

  const producto = async (n: NegocioNucleo, precio = 10) => {
    const [{ id_linea: idLinea }] = await ds.query<{ id_linea: number }[]>(
      'SELECT id_linea FROM linea WHERE id_negocio = $1 LIMIT 1',
      [n.idNegocio],
    );
    return insertar(ds, 'producto', {
      id_negocio: n.idNegocio,
      id_linea: idLinea,
      codigo: `K-${++codigo}`,
      nombre: `Producto ${codigo}`,
      precio_venta: precio,
    });
  };
  const inicial = (n: NegocioNucleo, lineas: Linea[]) =>
    post(n, 'ajustes-inventario', {
      tipo: 'INICIAL',
      motivo: 'Inventario inicial',
      lineas,
    });
  const ajuste = (
    n: NegocioNucleo,
    tipo: string,
    fecha: string,
    lineas: Linea[],
  ) => post(n, 'ajustes-inventario', { tipo, fecha, motivo: tipo, lineas });
  const comprar = (
    n: NegocioNucleo,
    fecha: string,
    conFactura: boolean,
    lineas: Linea[],
  ) => post(n, 'compras', { fecha, conFactura, medioPago: 'EFECTIVO', lineas });
  const resumida = (
    n: NegocioNucleo,
    fecha: string,
    lineas: Linea[],
    medioPago = 'EFECTIVO',
  ) => post(n, 'ventas', { fecha, medioPago, lineas });
  const pos = (n: NegocioNucleo, lineas: Linea[]) =>
    post(n, 'pos/ventas', {
      claveEnvio: randomUUID(),
      medioPago: 'BANCO',
      lineas,
    });
  const gastar = (
    n: NegocioNucleo,
    fecha: string,
    monto: string,
    conFactura = false,
  ) =>
    post(n, 'gastos', {
      fecha,
      idCategoriaGasto: n.idCategoriaGasto,
      descripcion: `Gasto del ${fecha}`,
      monto,
      conFactura,
      medioPago: 'EFECTIVO',
    });
  const anular = (n: NegocioNucleo, ruta: string, id: unknown) =>
    post(n, `${ruta}/${String(id)}/anular`, { motivo: 'Prueba de anulación' });
  const cuadre = async (n: NegocioNucleo, mes: string) =>
    (await get(n, `contabilidad/cuadre?mes=${mes}`).expect(200)).body as {
      cuadra: boolean;
      igualdades: {
        inventario: Fila & { diferencias: Fila[] };
        ventas: Fila;
        resultado: Fila;
      };
      porProducto: (Fila & { producto: { idProducto: number } })[];
      gastos: string;
      resultadoContable: string;
    };
  /** Los ids de compra, venta y gasto se repiten: el documento se compara por tipo e id. */
  const esDocumento = (asiento: Fila, tipo: string, id: unknown) => {
    const documento = asiento.documento as Fila | null;
    return documento?.tipo === tipo && documento.id === id;
  };
  const deProducto = (c: Awaited<ReturnType<typeof cuadre>>, id: number) =>
    c.porProducto.find((x) => x.producto.idProducto === id);
  const sumaCuenta = async (
    n: NegocioNucleo,
    codigoSistema: string,
    condicion: string,
    parametros: unknown[] = [],
  ) =>
    (
      await ds.query<{ s: string | null }[]>(
        `SELECT sum(d.debe - d.haber) AS s
           FROM asiento_detalle d
           JOIN asiento a ON a.id_asiento = d.id_asiento
           JOIN cuenta c ON c.id_cuenta = d.id_cuenta
          WHERE d.id_negocio = $1 AND c.codigo_sistema = $2 AND ${condicion}`,
        [n.idNegocio, codigoSistema, ...parametros],
      )
    )[0].s ?? '0';
  const preparar = async (
    nombre: string,
    opciones: {
      regimen?: 'GENERAL' | 'SIMPLIFICADO';
      metodoValuacion?: 'PPP' | 'PEPS';
    } = {},
  ) => {
    const negocio = await crearNegocioDePrueba(ds, nombre, {
      fechaInicio: INICIO,
      ...opciones,
    });
    const dueno = await crearUsuarioDePrueba(ds, { negocio });
    const n = await prepararNegocioNucleo(ds, negocio, dueno.idUsuario);
    tokens.set(n.idNegocio, await login(dueno));
    return { n, negocio };
  };

  beforeAll(async () => {
    app = await crearApp([], { reloj });
    ds = app.get(DataSource);
    await limpiarBase(ds);
    const conA = await preparar('Tienda A');
    a = conA.n;
    negocioA = conA.negocio;
    p = (
      await preparar('Tienda P', {
        regimen: 'SIMPLIFICADO',
        metodoValuacion: 'PEPS',
      })
    ).n;
    b = (await preparar('Tienda B')).n;
    tokenEmpleadoA = await login(
      await crearUsuarioDePrueba(ds, { negocio: negocioA, rol: 'EMPLEADO' }),
    );

    // --- A, noviembre ---
    [p1, p2, p3, p4] = [
      await producto(a),
      await producto(a, 7.33),
      await producto(a),
      await producto(a),
    ];
    await inicial(a, [
      { idProducto: p1, cantidad: '10', costoUnitario: '6' },
      { idProducto: p2, cantidad: '20', costoUnitario: '3.3333' },
      { idProducto: p3, cantidad: '5', costoUnitario: '4' },
      { idProducto: p4, cantidad: '2', costoUnitario: '5' },
    ]);
    await comprar(a, '2026-11-05', true, [
      { idProducto: p1, cantidad: '10', importe: '100' },
    ]);
    await comprar(a, '2026-11-05', false, [
      { idProducto: p3, cantidad: '5', importe: '23.45' },
    ]);
    ventaNoviembre = await resumida(a, '2026-11-10', [
      { idProducto: p1, cantidad: '3', importe: '33.33' },
      { idProducto: p2, cantidad: '7', importe: '25.55' },
    ]);
    mermaNoviembre = await ajuste(a, 'MERMA', '2026-11-12', [
      { idProducto: p2, cantidad: '2' },
    ]);
    await ajuste(a, 'SOBRANTE', '2026-11-13', [
      { idProducto: p3, cantidad: '1', costoUnitario: '4.5' },
    ]);
    await gastar(a, '2026-11-15', '100', true);
    await gastar(a, '2026-11-16', '45.50');
    const anulado = await gastar(a, '2026-11-18', '30');
    await anular(a, 'gastos', anulado.idGasto);
    ventaAnulada = await resumida(a, '2026-11-20', [
      { idProducto: p4, cantidad: '1', importe: '9' },
    ]);
    await anular(a, 'ventas', ventaAnulada.idVenta);
    // Registrado después, con una fecha anterior: el diario lo ordena por fecha.
    gastoAnterior = await gastar(a, '2026-11-03', '20');

    // --- A, diciembre ---
    await comprar(a, '2026-12-02', true, [
      { idProducto: p2, cantidad: '10', importe: '40' },
    ]);
    const compraAnulada = await comprar(a, '2026-12-03', false, [
      { idProducto: p1, cantidad: '1', importe: '8' },
    ]);
    await anular(a, 'compras', compraAnulada.idCompra);
    await ajuste(a, 'CONTEO', '2026-12-05', [
      { idProducto: p3, cantidad: '9' },
    ]);
    await gastar(a, '2026-12-10', '60', true);
    await pos(a, [
      { idProducto: p1, cantidad: '2' },
      { idProducto: p2, cantidad: '3' },
    ]);

    // --- P (PEPS, Simplificado) ---
    const q1 = await producto(p);
    await inicial(p, [{ idProducto: q1, cantidad: '5', costoUnitario: '2' }]);
    await comprar(p, '2026-11-05', false, [
      { idProducto: q1, cantidad: '5', importe: '15' },
    ]);
    await resumida(p, '2026-11-10', [
      { idProducto: q1, cantidad: '7', importe: '70' },
    ]);
    await ajuste(p, 'MERMA', '2026-11-12', [{ idProducto: q1, cantidad: '1' }]);
    await gastar(p, '2026-11-15', '50');
    await comprar(p, '2026-12-02', false, [
      { idProducto: q1, cantidad: '4', importe: '14' },
    ]);
    await pos(p, [{ idProducto: q1, cantidad: '2' }]);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('cuadre (spec §5.10, decisión 213)', () => {
    it('las tres igualdades cuadran en noviembre y diciembre, en PPP General y en PEPS Simplificado', async () => {
      for (const n of [a, p]) {
        for (const mes of ['2026-11', '2026-12']) {
          const c = await cuadre(n, mes);
          expect({
            negocio: n.idNegocio,
            mes,
            cuadra: c.cuadra,
            igualdades: c.igualdades,
          }).toMatchObject({
            cuadra: true,
            igualdades: {
              inventario: { cuadra: true, diferencias: [] },
              ventas: { cuadra: true },
              resultado: { cuadra: true },
            },
          });
          expect(c.igualdades.inventario.cuenta).toBe(
            c.igualdades.inventario.kardex,
          );
          expect(c.igualdades.resultado.utilidadProductos).toBe(
            c.resultadoContable,
          );
        }
      }
    });

    it('noviembre después de diciembre: el inventario al 30/11 sale del kardex, no de la existencia', async () => {
      const noviembre = await cuadre(a, '2026-11');
      const contable = await sumaCuenta(
        a,
        'INVENTARIO',
        `a.fecha <= '2026-11-30'`,
      );
      expect(noviembre.igualdades.inventario.cuenta).toBe(
        Number(contable).toFixed(2),
      );
      const [{ actual }] = await ds.query<{ actual: string }[]>(
        'SELECT sum(valor) AS actual FROM existencia WHERE id_negocio = $1',
        [a.idNegocio],
      );
      expect(noviembre.igualdades.inventario.kardex).not.toBe(actual);
      const diciembre = await cuadre(a, '2026-12');
      expect(diciembre.igualdades.inventario.kardex).toBe(actual);
    });

    it('por producto: VN, CV y pérdida como en sus documentos; G = Σ gastos netos; la venta anulada no deja nada', async () => {
      const c = await cuadre(a, '2026-11');
      const venta = (
        await get(a, `ventas/${String(ventaNoviembre.idVenta)}`).expect(200)
      ).body as { lineas: Fila[] };
      for (const linea of venta.lineas) {
        expect(deProducto(c, linea.idProducto as number)).toMatchObject({
          ventaNeta: linea.neto,
          costoVenta: linea.costo,
        });
      }
      const merma = (mermaNoviembre.lineas as Fila[])[0];
      expect(deProducto(c, p2)).toMatchObject({
        perdidas: merma.valor,
        perdidaInventario: merma.valor,
      });
      expect(deProducto(c, p3)).toMatchObject({
        sobrantes: '4.50',
        perdidaInventario: '-4.50',
        margenContribucion: '4.50',
      });
      // 87 + 45,50 + 20; el gasto anulado en el mes no suma.
      expect(c.gastos).toBe('152.50');
      expect(deProducto(c, p4)).toBeUndefined();
    });

    it('A1: un asiento manual sobre un producto sin movimientos en el mes aparece en diferencias', async () => {
      const { n: d } = await preparar('Tienda D');
      const quieto = await producto(d);
      await inicial(d, [
        { idProducto: quieto, cantidad: '3', costoUnitario: '2' },
      ]);
      expect((await cuadre(d, '2026-12')).cuadra).toBe(true);
      await ds.transaction(async (m) => {
        const idAsiento = await insertar(m, 'asiento', {
          id_negocio: d.idNegocio,
          numero: 9000,
          fecha: '2026-11-25',
          glosa: 'Asiento manual de prueba',
          tipo: 'MANUAL',
        });
        await insertar(m, 'asiento_detalle', {
          id_negocio: d.idNegocio,
          id_asiento: idAsiento,
          id_cuenta: d.cuentas.INVENTARIO.idCuenta,
          usa_auxiliar_producto: true,
          id_producto: quieto,
          debe: 5,
          haber: 0,
        });
        await insertar(m, 'asiento_detalle', {
          id_negocio: d.idNegocio,
          id_asiento: idAsiento,
          id_cuenta: d.cuentas.CAPITAL.idCuenta,
          usa_auxiliar_producto: false,
          id_producto: null,
          debe: 0,
          haber: 5,
        });
      });
      const c = await cuadre(d, '2026-12');
      expect(c.cuadra).toBe(false);
      expect(c.igualdades.inventario).toMatchObject({
        cuadra: false,
        cuenta: '11.00',
        kardex: '6.00',
        diferencias: [
          {
            producto: { idProducto: quieto },
            contable: '11.00',
            kardex: '6.00',
            diferencia: '5.00',
          },
        ],
      });
      expect(c.igualdades.ventas.cuadra).toBe(true);
      expect(c.igualdades.resultado.cuadra).toBe(true);
    });

    it('un mes futuro o anterior a fecha_inicio → 400; por defecto, el mes en curso', async () => {
      await get(a, 'contabilidad/cuadre?mes=2027-01').expect(400);
      await get(a, 'contabilidad/cuadre?mes=2026-10').expect(400);
      await get(a, 'contabilidad/cuadre?mes=2026-13').expect(400);
      const porDefecto = await get(a, 'contabilidad/cuadre').expect(200);
      expect(porDefecto.body).toMatchObject({
        mes: '2026-12',
        desde: '2026-12-01',
        hasta: '2026-12-31',
      });
    });
  });

  describe('libro diario (decisión 215)', () => {
    it('orden (fecha, numero), el documento y su número, la reversión y el resumen del mes', async () => {
      const res = await get(
        a,
        'contabilidad/diario?mes=2026-11&tamano=100',
      ).expect(200);
      const items = res.body.items as (Fila & { lineas: Fila[] })[];
      const ordenados = [...items].sort(
        (x, y) =>
          String(x.fecha).localeCompare(String(y.fecha)) ||
          (x.numero as number) - (y.numero as number),
      );
      expect(items.map((x) => x.idAsiento)).toEqual(
        ordenados.map((x) => x.idAsiento),
      );
      // El gasto del 03/11 se registró al final, pero va antes que el del 05/11.
      const delGasto = items.findIndex((x) =>
        esDocumento(x, 'GASTO', gastoAnterior.idGasto),
      );
      expect(items[delGasto]).toMatchObject({
        fecha: '2026-11-03',
        documento: { tipo: 'GASTO', numero: gastoAnterior.numero },
      });
      expect(items[delGasto].numero).toBeGreaterThan(
        items[delGasto + 1].numero as number,
      );

      const deLaVenta = items.filter((x) =>
        esDocumento(x, 'VENTA', ventaAnulada.idVenta),
      );
      expect(deLaVenta.map((x) => x.tipo)).toEqual(['AUTOMATICO', 'REVERSION']);
      expect(deLaVenta[1].asientoRevertido).toEqual({
        idAsiento: deLaVenta[0].idAsiento,
        numero: deLaVenta[0].numero,
      });
      expect(deLaVenta[0].documento).toMatchObject({
        tipo: 'VENTA',
        numero: ventaAnulada.numero,
      });
      expect(deLaVenta[0].lineas).toContainEqual(
        expect.objectContaining({
          cuenta: expect.objectContaining({ codigo: '4.1.1.01' }) as unknown,
          producto: expect.objectContaining({ idProducto: p4 }) as unknown,
          haber: '7.83',
        }),
      );

      const [{ n: cantidad }] = await ds.query<{ n: string }[]>(
        `SELECT count(*) AS n FROM asiento WHERE id_negocio = $1 AND fecha BETWEEN '2026-11-01' AND '2026-11-30'`,
        [a.idNegocio],
      );
      expect(res.body.total).toBe(Number(cantidad));
      expect(res.body.resumen.cantidadAsientos).toBe(Number(cantidad));
      expect(res.body.resumen.totalDebe).toBe(res.body.resumen.totalHaber);
      const pagina2 = await get(
        a,
        'contabilidad/diario?mes=2026-11&tamano=2&pagina=2',
      ).expect(200);
      expect((pagina2.body.items as Fila[]).map((x) => x.idAsiento)).toEqual(
        items.slice(2, 4).map((x) => x.idAsiento),
      );
      const reversiones = await get(
        a,
        'contabilidad/diario?mes=2026-11&tipo=REVERSION',
      ).expect(200);
      expect(
        (reversiones.body.items as Fila[]).every((x) => x.tipo === 'REVERSION'),
      ).toBe(true);
      expect(reversiones.body.total).toBe(2);
    });
  });

  describe('libro mayor (decisión 214)', () => {
    it('Caja deudora: saldo anterior de noviembre, acumulado por movimiento y el mismo en la segunda página', async () => {
      const caja = a.cuentas.CAJA.idCuenta;
      const res = await get(
        a,
        `contabilidad/mayor?idCuenta=${caja}&tamano=100`,
      ).expect(200);
      expect(res.body).toMatchObject({
        desde: '2026-12-01',
        hasta: HOY,
        cuenta: { naturaleza: 'DEUDORA' },
      });
      const anterior = await sumaCuenta(a, 'CAJA', `a.fecha < '2026-12-01'`);
      expect(res.body.saldoAnterior).toBe(Number(anterior).toFixed(2));
      const items = res.body.items as Fila[];
      let saldo = Number(anterior);
      for (const m of items) {
        saldo += Number(m.debe) - Number(m.haber);
        expect(m.saldo).toBe(saldo.toFixed(2));
      }
      expect(res.body.totales.saldoFinal).toBe(saldo.toFixed(2));
      const pagina2 = await get(
        a,
        `contabilidad/mayor?idCuenta=${caja}&tamano=2&pagina=2`,
      ).expect(200);
      expect((pagina2.body.items as Fila[]).map((m) => m.saldo)).toEqual(
        items.slice(2, 4).map((m) => m.saldo),
      );
    });

    it('Ventas acreedora: el saldo es haber − debe', async () => {
      const ventas = a.cuentas.VENTAS.idCuenta;
      const res = await get(
        a,
        `contabilidad/mayor?idCuenta=${ventas}&desde=2026-11-01&hasta=2026-11-30&tamano=100`,
      ).expect(200);
      expect(res.body.cuenta.naturaleza).toBe('ACREEDORA');
      expect(res.body.saldoAnterior).toBe('0.00');
      const noviembre = await cuadre(a, '2026-11');
      expect(res.body.totales.saldoFinal).toBe(
        noviembre.igualdades.ventas.cuenta,
      );
    });

    it('el auxiliar de un producto en Inventario termina en su stock valorado', async () => {
      const res = await get(
        a,
        `contabilidad/mayor?idCuenta=${a.cuentas.INVENTARIO.idCuenta}&idProducto=${p1}&desde=2026-11-01&tamano=100`,
      ).expect(200);
      expect(
        (res.body.items as Fila[]).every(
          (m) => (m.producto as Fila).idProducto === p1,
        ),
      ).toBe(true);
      const [{ valor }] = await ds.query<{ valor: string }[]>(
        'SELECT valor FROM existencia WHERE id_producto = $1',
        [p1],
      );
      expect(res.body.totales.saldoFinal).toBe(valor);
    });

    it('idProducto en una cuenta sin auxiliar → 400; cuenta o producto de otro negocio → 404', async () => {
      await get(
        a,
        `contabilidad/mayor?idCuenta=${a.cuentas.CAJA.idCuenta}&idProducto=${p1}`,
      ).expect(400);
      await get(
        a,
        `contabilidad/mayor?idCuenta=${b.cuentas.CAJA.idCuenta}`,
      ).expect(404);
      await get(
        a,
        `contabilidad/mayor?idCuenta=${a.cuentas.INVENTARIO.idCuenta}&idProducto=${b.idProducto}`,
      ).expect(404);
      await get(a, 'contabilidad/mayor').expect(400);
      await get(
        a,
        `contabilidad/mayor?idCuenta=${a.cuentas.CAJA.idCuenta}&desde=2026-12-10&hasta=2026-12-01`,
      ).expect(400);
    });
  });

  describe('plan de cuentas, permisos y aislamiento', () => {
    it('el plan: las hojas de spec §5.8, la agrupadora 5.2.1 y sus subcuentas', async () => {
      const res = await get(a, 'contabilidad/plan-cuentas').expect(200);
      const plan = res.body as Fila[];
      expect(plan.find((c) => c.codigo === '1.1.4.01')).toMatchObject({
        tipo: 'ACTIVO',
        naturaleza: 'DEUDORA',
        usaAuxiliarProducto: true,
        esAgrupadora: false,
      });
      const agrupadora = plan.find((c) => c.codigo === '5.2.1')!;
      expect(agrupadora.esAgrupadora).toBe(true);
      expect(
        plan.filter((c) => c.idCuentaPadre === agrupadora.idCuenta),
      ).toHaveLength(5);
      expect(plan.map((c) => c.codigo)).toEqual(
        [...plan.map((c) => c.codigo as string)].sort(),
      );
    });

    it('el Empleado → 403 en las cuatro rutas', async () => {
      for (const ruta of [
        'contabilidad/plan-cuentas',
        'contabilidad/diario',
        `contabilidad/mayor?idCuenta=${a.cuentas.CAJA.idCuenta}`,
        'contabilidad/cuadre',
      ]) {
        await get(a, ruta, tokenEmpleadoA).expect(403);
      }
    });

    it('B no ve nada de A en el diario, el mayor ni el cuadre', async () => {
      await gastar(b, '2026-12-05', '10');
      const diario = await get(b, 'contabilidad/diario?tamano=100').expect(200);
      const [{ ids }] = await ds.query<{ ids: number[] }[]>(
        'SELECT array_agg(id_asiento) AS ids FROM asiento WHERE id_negocio = $1',
        [a.idNegocio],
      );
      expect(
        (diario.body.items as Fila[]).some((x) =>
          ids.includes(x.idAsiento as number),
        ),
      ).toBe(false);
      expect(diario.body.total).toBe(1);
      const mayor = await get(
        b,
        `contabilidad/mayor?idCuenta=${b.cuentas.CAJA.idCuenta}`,
      ).expect(200);
      expect(mayor.body.totales).toMatchObject({
        haber: '10.00',
        saldoFinal: '-10.00',
      });
      const c = await cuadre(b, '2026-12');
      expect(c).toMatchObject({
        cuadra: true,
        porProducto: [],
        gastos: '10.00',
      });
    });
  });

  // Al final: el reloj pasa a enero de 2027.
  describe('gestión nueva (decisión 214)', () => {
    it('el mayor de Ventas reinicia el 1 de enero; el de Caja no', async () => {
      reloj.fijar('2027-01-10');
      await pos(a, [{ idProducto: p1, cantidad: '1' }]);
      const ventas = await get(
        a,
        `contabilidad/mayor?idCuenta=${a.cuentas.VENTAS.idCuenta}&desde=2026-12-01&hasta=2027-01-10&tamano=100`,
      ).expect(200);
      const items = ventas.body.items as Fila[];
      const deEnero = items.filter((m) => String(m.fecha) >= '2027-01-01');
      expect(deEnero).toHaveLength(1);
      // El saldo de enero es solo lo de enero; diciembre arrastra noviembre.
      expect(deEnero[0].saldo).toBe(deEnero[0].haber);
      expect(ventas.body.totales.saldoFinal).toBe(deEnero[0].haber);
      const noviembre = await cuadre(a, '2026-11');
      expect(ventas.body.saldoAnterior).toBe(
        noviembre.igualdades.ventas.cuenta,
      );
      const ultimoDeDiciembre = items
        .filter((m) => String(m.fecha) < '2027-01-01')
        .at(-1)!;
      const anual = await sumaCuenta(
        a,
        'VENTAS',
        `a.fecha BETWEEN '2026-01-01' AND '2026-12-31'`,
      );
      expect(ultimoDeDiciembre.saldo).toBe((-Number(anual)).toFixed(2));

      const caja = await get(
        a,
        `contabilidad/mayor?idCuenta=${a.cuentas.CAJA.idCuenta}&desde=2026-12-01&hasta=2027-01-10&tamano=100`,
      ).expect(200);
      const siempre = await sumaCuenta(a, 'CAJA', 'true');
      expect(caja.body.totales.saldoFinal).toBe(Number(siempre).toFixed(2));
      expect((caja.body.items as Fila[]).at(-1)!.saldo).toBe(
        Number(siempre).toFixed(2),
      );
      expect((await cuadre(a, '2027-01')).cuadra).toBe(true);
    });
  });
});

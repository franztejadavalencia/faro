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
import { crearUsuarioConPermisos } from './utils/roles-de-prueba';
import {
  crearNegocioDePrueba,
  crearUsuarioDePrueba,
} from './utils/usuarios-de-prueba';

type Fila = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const HOY = '2026-12-20';

/** Dashboard: evolución mensual, mes contra mes y marca del régimen (D15, spec §4.10). */
describe('Dashboard (e2e)', () => {
  let app: NestExpressApplication;
  let ds: DataSource;
  const tokens = new Map<number, string>();
  let codigo = 0;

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
  const crear = async (n: NegocioNucleo, ruta: string, cuerpo: Fila) =>
    (
      await http()
        .post(`/api/${ruta}`)
        .set(como(tk(n)))
        .send(cuerpo)
        .expect(201)
    ).body as Fila;
  const dashboard = (token: string, consulta = '') =>
    http().get(`/api/analisis/dashboard${consulta}`).set(como(token));
  const estado = async (token: string, mes: string) =>
    (
      await http()
        .get(`/api/analisis/estado-resultados?mes=${mes}`)
        .set(como(token))
        .expect(200)
    ).body as Fila;
  const cerrar = (n: NegocioNucleo, mes: string) =>
    http()
      .post('/api/cierre/cerrar')
      .set(como(tk(n)))
      .send({ mes })
      .expect(200);
  const cuadre = async (n: NegocioNucleo, mes: string) =>
    (
      await http()
        .get(`/api/contabilidad/cuadre?mes=${mes}`)
        .set(como(tk(n)))
        .expect(200)
    ).body as Fila;

  const producto = async (n: NegocioNucleo) => {
    const idLinea = await insertar(ds, 'linea', {
      id_negocio: n.idNegocio,
      nombre: `Surtido ${++codigo}`,
    });
    return insertar(ds, 'producto', {
      id_negocio: n.idNegocio,
      id_linea: idLinea,
      codigo: `H-${codigo}`,
      nombre: `Producto ${codigo}`,
      precio_venta: 10,
    });
  };
  const inicial = (n: NegocioNucleo, lineas: Fila[]) =>
    crear(n, 'ajustes-inventario', {
      tipo: 'INICIAL',
      motivo: 'Inventario inicial',
      lineas,
    });
  const vender = (n: NegocioNucleo, fecha: string, lineas: Fila[]) =>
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
  const preparar = async (
    nombre: string,
    fechaInicio: string,
    regimen?: 'GENERAL' | 'SIMPLIFICADO',
  ) => {
    const negocio = await crearNegocioDePrueba(ds, nombre, {
      fechaInicio,
      regimen,
    });
    const dueno = await crearUsuarioDePrueba(ds, { negocio });
    const n = await prepararNegocioNucleo(ds, negocio, dueno.idUsuario);
    tokens.set(n.idNegocio, await login(dueno));
    return { n, negocio };
  };

  beforeAll(async () => {
    app = await crearApp([], { reloj: new RelojFijo(HOY) });
    ds = app.get(DataSource);
    await limpiarBase(ds);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('septiembre a noviembre cerrados, diciembre abierto, cambio de régimen en noviembre', () => {
    let a: NegocioNucleo;
    let negocioA: Negocio;
    let serie: Fila;

    beforeAll(async () => {
      ({ n: a, negocio: negocioA } = await preparar(
        'Tienda A',
        '2026-09-01',
        'SIMPLIFICADO',
      ));
      const p = await producto(a);
      await inicial(a, [
        { idProducto: p, cantidad: '100', costoUnitario: '1' },
      ]);
      // Simplificado: VN = lo cobrado. CV 10 cada mes (10 u. a 1,00).
      await vender(a, '2026-09-10', [
        { idProducto: p, cantidad: '10', importe: '100' },
      ]);
      await gastar(a, '2026-09-15', '10');
      await cerrar(a, '2026-09');
      await vender(a, '2026-10-10', [
        { idProducto: p, cantidad: '10', importe: '100' },
      ]);
      await gastar(a, '2026-10-15', '20');
      await cerrar(a, '2026-10');
      // A3: el cambio, con noviembre abierto y sin documentos de noviembre.
      await http()
        .post('/api/negocio/regimen')
        .set(como(tk(a)))
        .send({ regimen: 'GENERAL', fechaDesde: '2026-11-01' })
        .expect(201);
      // General: con los mismos precios, 100,00 → VN 84,00.
      await vender(a, '2026-11-10', [
        { idProducto: p, cantidad: '10', importe: '100' },
      ]);
      await cerrar(a, '2026-11');
      await vender(a, '2026-12-10', [
        { idProducto: p, cantidad: '5', importe: '50' },
      ]);
      serie = (await dashboard(tk(a), '?meses=4').expect(200)).body as Fila;
    });

    it('3 meses cerrados y diciembre preliminar, del más antiguo al más reciente', () => {
      expect(serie).toMatchObject({ desde: '2026-09', hasta: '2026-12' });
      expect(serie.meses.map((m: Fila) => [m.mes, m.estado])).toEqual([
        ['2026-09', 'CERRADO'],
        ['2026-10', 'CERRADO'],
        ['2026-11', 'CERRADO'],
        ['2026-12', 'PRELIMINAR'],
      ]);
      expect(
        serie.meses.map((m: Fila) => [
          m.ventaNeta,
          m.costoVenta,
          m.margenContribucion,
          m.gastoTotal,
          m.resultadoNegocio,
        ]),
      ).toEqual([
        ['100.00', '10.00', '90.00', '10.00', '80.00'],
        ['100.00', '10.00', '90.00', '20.00', '70.00'],
        ['84.00', '10.00', '74.00', '0.00', '74.00'],
        ['42.00', '5.00', '37.00', '0.00', '37.00'],
      ]);
    });

    it('cada mes de la serie es igual a los totales del estado de resultados de ese mes', async () => {
      for (const m of serie.meses as Fila[]) {
        const e = await estado(tk(a), m.mes);
        expect(e.estado).toBe(m.estado);
        expect(e.totales).toMatchObject({
          unidades: m.unidades,
          ventaNeta: m.ventaNeta,
          costoVenta: m.costoVenta,
          margenContribucion: m.margenContribucion,
          mcPorcentaje: m.mcPorcentaje,
          gastoTotal: m.gastoTotal,
          gastoSinAsignar: m.gastoSinAsignar,
          utilidadNeta: m.utilidadNeta,
          resultadoNegocio: m.resultadoNegocio,
        });
      }
    });

    it('el resultado del negocio de cada mes es el resultado contable del cuadre', async () => {
      for (const m of serie.meses as Fila[]) {
        const c = await cuadre(a, m.mes);
        expect(m.resultadoNegocio).toBe(c.resultadoContable);
      }
    });

    it('marca del régimen: solo noviembre cambia, y con los mismos precios la venta neta baja al 84 %', () => {
      expect(
        serie.meses.map((m: Fila) => [
          m.mes,
          m.regimen.codigo,
          m.cambioDeRegimen,
        ]),
      ).toEqual([
        ['2026-09', 'SIMPLIFICADO', false],
        ['2026-10', 'SIMPLIFICADO', false],
        ['2026-11', 'GENERAL', true],
        ['2026-12', 'GENERAL', false],
      ]);
      expect(serie.meses[2].regimen.nombre).toEqual(expect.any(String));
      expect(serie.meses[2].variacion.ventaNeta).toEqual({
        absoluta: '-16.00',
        porcentaje: '-16.00',
      });
    });

    it('variación contra el mes anterior: absoluta y %; el mes de fecha_inicio no tiene', () => {
      const v = (i: number) => serie.meses[i].variacion;
      expect(v(0)).toBeNull();
      expect(v(1)).toEqual({
        ventaNeta: { absoluta: '0.00', porcentaje: '0.00' },
        margenContribucion: { absoluta: '0.00', porcentaje: '0.00' },
        resultadoNegocio: { absoluta: '-10.00', porcentaje: '-12.50' },
      });
      expect(v(2).resultadoNegocio).toEqual({
        absoluta: '4.00',
        porcentaje: '5.71',
      });
      expect(v(3).ventaNeta).toEqual({
        absoluta: '-42.00',
        porcentaje: '-50.00',
      });
    });

    it('meses=1 compara contra el mes anterior aunque no salga en la serie (A1)', async () => {
      const uno = (await dashboard(tk(a), '?meses=1&hasta=2026-12').expect(200))
        .body as Fila;
      expect(uno.meses).toHaveLength(1);
      expect(uno.meses[0].variacion.ventaNeta).toEqual({
        absoluta: '-42.00',
        porcentaje: '-50.00',
      });
      const inicio = (
        await dashboard(tk(a), '?meses=1&hasta=2026-09').expect(200)
      ).body as Fila;
      expect(inicio.meses[0].variacion).toBeNull();
    });

    it('un cambio de régimen en el primer mes de la ventana también se marca', async () => {
      const desdeNoviembre = (
        await dashboard(tk(a), '?meses=2&hasta=2026-12').expect(200)
      ).body as Fila;
      expect(desdeNoviembre.meses.map((m: Fila) => m.cambioDeRegimen)).toEqual([
        true,
        false,
      ]);
    });

    it('meses más largo que el historial: empieza en fecha_inicio', async () => {
      const todo = (await dashboard(tk(a), '?meses=12').expect(200))
        .body as Fila;
      expect(todo.desde).toBe('2026-09');
      expect(todo.meses).toHaveLength(4);
    });

    it('mes futuro, anterior a fecha_inicio, mal escrito y meses fuera de 1 a 12 → 400', async () => {
      await dashboard(tk(a), '?hasta=2027-01').expect(400);
      await dashboard(tk(a), '?hasta=2026-08').expect(400);
      await dashboard(tk(a), '?hasta=2026-1').expect(400);
      await dashboard(tk(a), '?meses=0').expect(400);
      await dashboard(tk(a), '?meses=13').expect(400);
      await dashboard(tk(a), '?meses=abc').expect(400);
    });

    it('toda la serie se lee en una sola transacción', async () => {
      const espia = jest.spyOn(ds, 'transaction');
      try {
        await dashboard(tk(a), '?meses=4').expect(200);
        expect(espia).toHaveBeenCalledTimes(1);
        expect(espia.mock.calls[0][0]).toBe('REPEATABLE READ');
      } finally {
        espia.mockRestore();
      }
    });

    it('el Empleado → 403', async () => {
      const empleado = await login(
        await crearUsuarioDePrueba(ds, { negocio: negocioA, rol: 'EMPLEADO' }),
      );
      await dashboard(empleado).expect(403);
    });

    it('sin ver_costos no salen los costos, el MC, la utilidad ni sus variaciones; con ver_costos, sí', async () => {
      const sin = await login(
        await crearUsuarioConPermisos(ds, negocioA, ['dashboard.ver']),
      );
      const con = await login(
        await crearUsuarioConPermisos(ds, negocioA, [
          'dashboard.ver',
          'dashboard.ver_costos',
        ]),
      );
      const s = (await dashboard(sin, '?meses=4').expect(200)).body as Fila;
      expect(s.meses).toHaveLength(4);
      for (const m of s.meses as Fila[]) {
        for (const c of [
          'costoVenta',
          'margenContribucion',
          'mcPorcentaje',
          'utilidadNeta',
          'resultadoNegocio',
        ]) {
          expect(m).not.toHaveProperty(c);
        }
        expect(m).toHaveProperty('ventaNeta');
        expect(m).toHaveProperty('gastoTotal');
        expect(m).toHaveProperty('regimen');
        if (m.variacion) {
          expect(Object.keys(m.variacion)).toEqual(['ventaNeta']);
        }
      }
      const c = (await dashboard(con, '?meses=4').expect(200)).body as Fila;
      expect(c).toEqual(serie);
    });

    it('aislamiento: otro negocio ve solo lo suyo, y un mes sin movimientos va con ceros', async () => {
      const { n: b } = await preparar('Tienda B', '2026-11-01', 'GENERAL');
      const pb = await producto(b);
      await inicial(b, [{ idProducto: pb, cantidad: '5', costoUnitario: '2' }]);
      await vender(b, '2026-11-05', [
        { idProducto: pb, cantidad: '1', importe: '10' },
      ]);
      const r = (await dashboard(tk(b)).expect(200)).body as Fila;
      expect(r).toMatchObject({ desde: '2026-11', hasta: '2026-12' });
      expect(
        r.meses.map((m: Fila) => [m.mes, m.ventaNeta, m.cambioDeRegimen]),
      ).toEqual([
        ['2026-11', '8.40', false],
        ['2026-12', '0.00', false],
      ]);
      expect(r.meses[1]).toMatchObject({
        unidades: '0.000',
        mcPorcentaje: null,
        gastoTotal: '0.00',
        resultadoNegocio: '0.00',
        estado: 'PRELIMINAR',
      });
      expect(r.meses[0].variacion).toBeNull();
      expect(r.meses[1].variacion.ventaNeta.porcentaje).toBe('-100.00');
      expect(
        ((await dashboard(tk(a), '?meses=4').expect(200)).body as Fila).meses[0]
          .ventaNeta,
      ).toBe('100.00');
    });
  });
});

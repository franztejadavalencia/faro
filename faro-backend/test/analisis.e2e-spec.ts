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

/** Estado de resultados y ranking (D14, spec §4.10 y §5.5). */
describe('Análisis (e2e)', () => {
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
  const estado = (token: string, mes?: string) =>
    http()
      .get(`/api/analisis/estado-resultados${mes ? `?mes=${mes}` : ''}`)
      .set(como(token));
  const ranking = (token: string, consulta = '') =>
    http().get(`/api/analisis/ranking${consulta}`).set(como(token));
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

  const lineaNueva = (n: NegocioNucleo, nombre: string) =>
    insertar(ds, 'linea', { id_negocio: n.idNegocio, nombre });
  const producto = (n: NegocioNucleo, idLinea: number, cod?: string) =>
    insertar(ds, 'producto', {
      id_negocio: n.idNegocio,
      id_linea: idLinea,
      codigo: cod ?? `D-${++codigo}`,
      nombre: `Producto ${codigo}`,
      precio_venta: 10,
    });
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
  const preparar = async (nombre: string) => {
    const negocio = await crearNegocioDePrueba(ds, nombre, {
      fechaInicio: '2026-11-01',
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

  describe('noviembre con dos líneas: preliminar, cierre, foto y ranking', () => {
    let a: NegocioNucleo;
    let negocioA: Negocio;
    let l1: number;
    let l2: number;
    let p1: number;
    let p2: number;
    let p3: number;
    let preliminar: Fila;

    beforeAll(async () => {
      ({ n: a, negocio: negocioA } = await preparar('Tienda A'));
      l1 = await lineaNueva(a, 'Bebidas');
      l2 = await lineaNueva(a, 'Limpieza');
      p1 = await producto(a, l1, 'B-1');
      p2 = await producto(a, l2, 'L-1');
      p3 = await producto(a, l1, 'B-2');
      await inicial(a, [
        { idProducto: p1, cantidad: '50', costoUnitario: '6' },
        { idProducto: p2, cantidad: '50', costoUnitario: '3' },
        { idProducto: p3, cantidad: '10', costoUnitario: '2' },
      ]);
      await vender(a, '2026-11-10', [
        { idProducto: p1, cantidad: '3', importe: '40' },
        { idProducto: p2, cantidad: '6', importe: '20' },
      ]);
      await crear(a, 'ajustes-inventario', {
        tipo: 'MERMA',
        fecha: '2026-11-12',
        motivo: 'Rotura',
        lineas: [{ idProducto: p3, cantidad: '1' }],
      });
      await gastar(a, '2026-11-15', '10');
    });

    it('noviembre abierto: PRELIMINAR, por producto y línea, con el resultado del negocio = resultado contable', async () => {
      preliminar = (await estado(tk(a), '2026-11').expect(200)).body as Fila;
      expect(preliminar).toMatchObject({
        mes: '2026-11',
        estado: 'PRELIMINAR',
        criterio: 'PORCENTAJE_VENTAS',
        avisos: [],
      });
      // VN 33,60 y 16,80; CV 18 y 18; la merma de B-2 resta 2 de su MC.
      expect(
        preliminar.productos.map((p: Fila) => [
          p.codigo,
          p.linea,
          p.unidades,
          p.ventaNeta,
          p.costoVenta,
          p.perdidaInventario,
          p.margenContribucion,
          p.gastoAsignado,
          p.utilidadNeta,
          p.resultado,
        ]),
      ).toEqual([
        [
          'B-1',
          'Bebidas',
          '3.000',
          '33.60',
          '18.00',
          '0.00',
          '15.60',
          '6.67',
          '8.93',
          'GANA',
        ],
        [
          'B-2',
          'Bebidas',
          '0.000',
          '0.00',
          '0.00',
          '2.00',
          '-2.00',
          '0.00',
          '-2.00',
          'PIERDE',
        ],
        [
          'L-1',
          'Limpieza',
          '6.000',
          '16.80',
          '18.00',
          '0.00',
          '-1.20',
          '3.33',
          '-4.53',
          'PIERDE',
        ],
      ]);
      expect(preliminar.productos[1].mcPorcentaje).toBeNull();
      expect(preliminar.productos[0].mcPorcentaje).toBe('46.43');
      expect(
        preliminar.lineas.map((l: Fila) => [
          l.nombre,
          l.cantidadProductos,
          l.margenContribucion,
          l.gastoAsignado,
          l.utilidadNeta,
          l.resultado,
        ]),
      ).toEqual([
        ['Bebidas', 2, '13.60', '6.67', '6.93', 'GANA'],
        ['Limpieza', 1, '-1.20', '3.33', '-4.53', 'PIERDE'],
      ]);
      const c = await cuadre(a, '2026-11');
      expect(preliminar.totales).toMatchObject({
        gastoTotal: '10.00',
        gastoSinAsignar: '0.00',
        utilidadNeta: c.resultadoContable,
        resultadoNegocio: c.resultadoContable,
        resultado: 'GANA',
      });
      // Σ UN_i = resultado contable del mes.
      const sumaUN = preliminar.productos
        .reduce((s: number, p: Fila) => s + Number(p.utilidadNeta), 0)
        .toFixed(2);
      expect(sumaUN).toBe(c.resultadoContable);
    });

    it('el ranking del mes abierto: orden, UN 0 fuera, líneas y límite', async () => {
      const r = (await ranking(tk(a), '?mes=2026-11').expect(200)).body as Fila;
      expect(r).toMatchObject({ estado: 'PRELIMINAR', limite: 5 });
      expect(r.productos.gana.map((x: Fila) => [x.posicion, x.codigo])).toEqual(
        [[1, 'B-1']],
      );
      expect(
        r.productos.pierde.map((x: Fila) => [
          x.posicion,
          x.codigo,
          x.utilidadNeta,
        ]),
      ).toEqual([
        [1, 'L-1', '-4.53'],
        [2, 'B-2', '-2.00'],
      ]);
      expect(r.lineas.gana.map((x: Fila) => x.nombre)).toEqual(['Bebidas']);
      expect(r.lineas.pierde.map((x: Fila) => x.nombre)).toEqual(['Limpieza']);
      const uno = (await ranking(tk(a), '?mes=2026-11&limite=1').expect(200))
        .body as Fila;
      expect(uno.productos.pierde.map((x: Fila) => x.codigo)).toEqual(['L-1']);
      await ranking(tk(a), '?limite=0').expect(400);
      await ranking(tk(a), '?limite=51').expect(400);
    });

    it('cerrado: la foto es igual a la preliminar de antes del cierre, y resultado del negocio = resultado contable', async () => {
      await cerrar(a, '2026-11');
      const cerrado = (await estado(tk(a), '2026-11').expect(200)).body as Fila;
      expect(cerrado.estado).toBe('CERRADO');
      const sinEstado = (r: Fila) => ({
        ...r,
        estado: undefined,
        avisos: undefined,
      });
      expect(sinEstado(cerrado)).toEqual(sinEstado(preliminar));
      const c = await cuadre(a, '2026-11');
      expect(cerrado.totales.resultadoNegocio).toBe(c.resultadoContable);
      const r = (await ranking(tk(a), '?mes=2026-11').expect(200)).body as Fila;
      expect(r.estado).toBe('CERRADO');
      expect(r.productos.gana.map((x: Fila) => x.codigo)).toEqual(['B-1']);
    });

    it('un producto que cambia de línea después del cierre sigue en la línea de la foto', async () => {
      await ds.query(
        'UPDATE producto SET id_linea = $1 WHERE id_producto = $2',
        [l2, p1],
      );
      const cerrado = (await estado(tk(a), '2026-11').expect(200)).body as Fila;
      const b1 = cerrado.productos.find((p: Fila) => p.codigo === 'B-1');
      expect(b1).toMatchObject({ idLinea: l1, linea: 'Bebidas' });
      expect(cerrado.lineas.map((l: Fila) => l.nombre)).toEqual([
        'Bebidas',
        'Limpieza',
      ]);
      await ds.query(
        'UPDATE producto SET id_linea = $1 WHERE id_producto = $2',
        [l1, p1],
      );
    });

    it('diciembre abierto: PRELIMINAR, y el resultado del negocio = resultado contable', async () => {
      await vender(a, '2026-12-10', [
        { idProducto: p1, cantidad: '1', importe: '15' },
      ]);
      const dic = (await estado(tk(a)).expect(200)).body as Fila;
      expect(dic).toMatchObject({
        mes: '2026-12',
        estado: 'PRELIMINAR',
        criterio: 'PORCENTAJE_VENTAS',
      });
      const c = await cuadre(a, '2026-12');
      expect(dic.totales.resultadoNegocio).toBe(c.resultadoContable);
      expect(dic.productos.map((p: Fila) => p.codigo)).toEqual(['B-1']);
    });

    it('mes futuro, anterior a fecha_inicio o mal escrito → 400', async () => {
      await estado(tk(a), '2027-01').expect(400);
      await estado(tk(a), '2026-10').expect(400);
      await estado(tk(a), '2026-1').expect(400);
      await ranking(tk(a), '?mes=2027-01').expect(400);
    });

    it('el Empleado → 403', async () => {
      const empleado = await login(
        await crearUsuarioDePrueba(ds, { negocio: negocioA, rol: 'EMPLEADO' }),
      );
      await estado(empleado, '2026-11').expect(403);
      await ranking(empleado).expect(403);
    });

    it('sin ver_costos no salen los campos de costo; con ver_costos, sí', async () => {
      const sin = await login(
        await crearUsuarioConPermisos(ds, negocioA, [
          'estado_resultados.ver',
          'ranking.ver',
        ]),
      );
      const con = await login(
        await crearUsuarioConPermisos(ds, negocioA, [
          'estado_resultados.ver',
          'estado_resultados.ver_costos',
          'ranking.ver',
          'ranking.ver_costos',
        ]),
      );
      const costos = [
        'costoVenta',
        'perdidaInventario',
        'margenContribucion',
        'mcPorcentaje',
        'utilidadNeta',
      ];
      const e = (await estado(sin, '2026-11').expect(200)).body as Fila;
      for (const fila of [...e.productos, ...e.lineas, e.totales]) {
        for (const c of costos) expect(fila).not.toHaveProperty(c);
        expect(fila).toHaveProperty('ventaNeta');
        expect(fila).toHaveProperty('gastoAsignado');
        expect(fila).toHaveProperty('resultado');
      }
      expect(e.totales).not.toHaveProperty('resultadoNegocio');
      expect(e.totales).toHaveProperty('gastoSinAsignar');
      const r = (await ranking(sin, '?mes=2026-11').expect(200)).body as Fila;
      for (const x of [
        ...r.productos.gana,
        ...r.productos.pierde,
        ...r.lineas.gana,
        ...r.lineas.pierde,
      ]) {
        expect(x).not.toHaveProperty('margenContribucion');
        expect(x).not.toHaveProperty('utilidadNeta');
        expect(x).toHaveProperty('posicion');
        expect(x).toHaveProperty('ventaNeta');
      }
      expect(r.productos.pierde.map((x: Fila) => x.codigo)).toEqual([
        'L-1',
        'B-2',
      ]);
      const completo = (await estado(con, '2026-11').expect(200)).body as Fila;
      expect(completo.totales).toHaveProperty('resultadoNegocio');
      expect(completo.productos[0]).toHaveProperty('costoVenta');
      const rc = (await ranking(con, '?mes=2026-11').expect(200)).body as Fila;
      expect(rc.productos.gana[0]).toHaveProperty('utilidadNeta');
    });

    it('aislamiento: otro negocio no ve estos productos ni líneas', async () => {
      const { n: b } = await preparar('Tienda B');
      const lb = await lineaNueva(b, 'Otra');
      const pb = await producto(b, lb, 'X-1');
      await inicial(b, [{ idProducto: pb, cantidad: '5', costoUnitario: '2' }]);
      await vender(b, '2026-11-05', [
        { idProducto: pb, cantidad: '1', importe: '10' },
      ]);
      const e = (await estado(tk(b), '2026-11').expect(200)).body as Fila;
      expect(e.productos.map((p: Fila) => p.codigo)).toEqual(['X-1']);
      expect(e.lineas.map((l: Fila) => l.nombre)).toEqual(['Otra']);
      const r = (await ranking(tk(b), '?mes=2026-11').expect(200)).body as Fila;
      expect(JSON.stringify(r)).not.toContain('B-1');
      expect(
        (await estado(tk(a), '2026-11').expect(200)).body.productos,
      ).toHaveLength(3);
    });
  });

  describe('casos del prorrateo', () => {
    it('un mes sin ventas: G entero sin asignar y el resultado del negocio negativo', async () => {
      const { n } = await preparar('Tienda D');
      const l = await lineaNueva(n, 'Única');
      const id = await producto(n, l);
      await inicial(n, [{ idProducto: id, cantidad: '3', costoUnitario: '2' }]);
      await gastar(n, '2026-11-10', '45.50');
      const e = (await estado(tk(n), '2026-11').expect(200)).body as Fila;
      expect(e.productos).toEqual([]);
      expect(e.totales).toMatchObject({
        gastoTotal: '45.50',
        gastoAsignado: '0.00',
        gastoSinAsignar: '45.50',
        resultadoNegocio: '-45.50',
        resultado: 'PIERDE',
        mcPorcentaje: null,
      });
      const r = (await ranking(tk(n), '?mes=2026-11').expect(200)).body as Fila;
      expect(r.productos).toEqual({ gana: [], pierde: [] });
    });

    it('MANUAL_LINEA incompleto: la preliminar responde con G sin asignar y un aviso sin montos', async () => {
      const { n } = await preparar('Tienda C');
      const [l1, l2] = [
        await lineaNueva(n, 'Bebidas'),
        await lineaNueva(n, 'Limpieza'),
      ];
      const conVentas = await producto(n, l1);
      const sinVentas = await producto(n, l2);
      await inicial(n, [
        { idProducto: conVentas, cantidad: '10', costoUnitario: '1' },
        { idProducto: sinVentas, cantidad: '10', costoUnitario: '1' },
      ]);
      await vender(n, '2026-11-05', [
        { idProducto: conVentas, cantidad: '1', importe: '10' },
      ]);
      await gastar(n, '2026-11-06', '100');
      await http()
        .patch('/api/negocio')
        .set(como(tk(n)))
        .send({ criterioProrrateo: 'MANUAL_LINEA' })
        .expect(200);
      const incompleto = (await estado(tk(n), '2026-11').expect(200))
        .body as Fila;
      expect(incompleto).toMatchObject({
        estado: 'PRELIMINAR',
        criterio: 'MANUAL_LINEA',
      });
      expect(incompleto.avisos).toHaveLength(1);
      expect(incompleto.avisos[0]).toContain('prorrateo manual');
      expect(incompleto.avisos[0]).not.toMatch(/\d/);
      expect(incompleto.totales).toMatchObject({
        gastoAsignado: '0.00',
        gastoSinAsignar: '100.00',
      });
      expect(incompleto.productos[0].ventaNeta).toBe('8.40');
      // El cierre sigue rechazándolo (decisión 143).
      await http()
        .post('/api/cierre/cerrar')
        .set(como(tk(n)))
        .send({ mes: '2026-11' })
        .expect(400);
      await http()
        .put('/api/negocio/prorrateo-lineas')
        .set(como(tk(n)))
        .send({
          porcentajes: [
            { idLinea: l1, porcentaje: '70' },
            { idLinea: l2, porcentaje: '30' },
          ],
        })
        .expect(200);
      const completo = (await estado(tk(n), '2026-11').expect(200))
        .body as Fila;
      expect(completo.avisos).toEqual([]);
      expect(completo.totales).toMatchObject({
        gastoAsignado: '70.00',
        gastoSinAsignar: '30.00',
      });
      const c = await cuadre(n, '2026-11');
      expect(completo.totales.resultadoNegocio).toBe(c.resultadoContable);
    });
  });
});

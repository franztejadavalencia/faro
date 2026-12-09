import { randomUUID } from 'crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { RelojFijo } from '../src/common/reloj/reloj-fijo';
import { Negocio } from '../src/plataforma/entities/negocio.entity';
import { crearApp } from './utils/crear-app';
import { limpiarBase } from './utils/limpiar-base';
import { ModuloInventarioPrueba } from './utils/controlador-inventario-prueba';
import {
  filaVenta,
  filaVentaDetalle,
  insertar,
  NegocioNucleo,
  prepararNegocioNucleo,
} from './utils/nucleo-de-prueba';
import { crearUsuarioConPermisos } from './utils/roles-de-prueba';
import {
  crearNegocioDePrueba,
  crearUsuarioDePrueba,
} from './utils/usuarios-de-prueba';

type Fila = Record<string, unknown>;
const INICIO = '2026-11-01';

/** Compras con kardex y asiento (D9, spec §4.5 y §5.1). */
describe('Compras (e2e)', () => {
  let app: NestExpressApplication;
  let ds: DataSource;
  let a: NegocioNucleo; // General, PPP
  let s: NegocioNucleo; // Simplificado
  let p: NegocioNucleo; // General, PEPS
  let b: NegocioNucleo;
  let negocioA: Negocio;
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
  const comprar = (n: NegocioNucleo, cuerpo: Fila) =>
    http()
      .post('/api/compras')
      .set(como(tk(n)))
      .send({
        fecha: '2026-11-10',
        conFactura: false,
        medioPago: 'EFECTIVO',
        ...cuerpo,
      });
  const anular = (n: NegocioNucleo, id: number) =>
    http()
      .post(`/api/compras/${id}/anular`)
      .set(como(tk(n)))
      .send({ motivo: 'Se cargó dos veces' });

  const nuevoProducto = async (n: NegocioNucleo) => {
    const [{ id_linea: idLinea }] = await ds.query<{ id_linea: number }[]>(
      'SELECT id_linea FROM linea WHERE id_negocio = $1 LIMIT 1',
      [n.idNegocio],
    );
    return insertar(ds, 'producto', {
      id_negocio: n.idNegocio,
      id_linea: idLinea,
      codigo: `C-${++codigo}`,
      nombre: `Mercadería ${codigo}`,
      precio_venta: 10,
    });
  };
  const asientoDe = async (idCompra: number, tipo = 'AUTOMATICO') => {
    const [asiento] = await ds.query<Fila[]>(
      `SELECT id_asiento, fecha::text AS fecha FROM asiento WHERE id_compra = $1 AND tipo = $2`,
      [idCompra, tipo],
    );
    if (!asiento) return null;
    return ds.query<Fila[]>(
      `SELECT c.codigo_sistema, l.id_producto, l.debe, l.haber
         FROM asiento_detalle l JOIN cuenta c ON c.id_cuenta = l.id_cuenta
        WHERE l.id_asiento = $1 ORDER BY l.id_asiento_detalle`,
      [asiento.id_asiento],
    );
  };
  const existenciaDe = async (idProducto: number) =>
    (
      await ds.query<Fila[]>(
        'SELECT cantidad, valor, costo_promedio FROM existencia WHERE id_producto = $1',
        [idProducto],
      )
    )[0];

  beforeAll(async () => {
    app = await crearApp([ModuloInventarioPrueba], {
      reloj: new RelojFijo('2026-12-20'),
    });
    ds = app.get(DataSource);
    await limpiarBase(ds);
    const preparar = async (
      nombre: string,
      opciones: {
        regimen?: 'GENERAL' | 'SIMPLIFICADO';
        metodoValuacion?: 'PPP' | 'PEPS';
      },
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
    const conA = await preparar('Tienda A', {});
    a = conA.n;
    negocioA = conA.negocio;
    s = (await preparar('Tienda S', { regimen: 'SIMPLIFICADO' })).n;
    p = (await preparar('Tienda P', { metodoValuacion: 'PEPS' })).n;
    b = (await preparar('Tienda B', {})).n;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('registrar (decisión 204: cantidad e importe)', () => {
    it('General con factura: Inventario 87 [p] y crédito fiscal 13 contra Caja 100', async () => {
      const id = await nuevoProducto(a);
      const res = await comprar(a, {
        conFactura: true,
        numeroFactura: ' 000123 ',
        idProveedor: a.idProveedor,
        lineas: [{ idProducto: id, cantidad: '10', importe: '100' }],
      }).expect(201);
      expect(res.body).toMatchObject({
        fecha: '2026-11-10',
        conFactura: true,
        numeroFactura: '000123',
        medioPago: 'EFECTIVO',
        regimen: { codigo: 'GENERAL' },
        proveedor: { idProveedor: a.idProveedor },
        totalBruto: '100.00',
        totalIva: '13.00',
        totalNeto: '87.00',
        lineas: [
          {
            idProducto: id,
            cantidad: '10.000',
            precioUnitario: '10.0000',
            bruto: '100.00',
            iva: '13.00',
            neto: '87.00',
            costoUnitario: '8.7000',
          },
        ],
      });
      expect(await asientoDe(res.body.idCompra)).toEqual([
        {
          codigo_sistema: 'INVENTARIO',
          id_producto: id,
          debe: '87.00',
          haber: '0.00',
        },
        {
          codigo_sistema: 'CREDITO_FISCAL_IVA',
          id_producto: null,
          debe: '13.00',
          haber: '0.00',
        },
        {
          codigo_sistema: 'CAJA',
          id_producto: null,
          debe: '0.00',
          haber: '100.00',
        },
      ]);
      expect(await existenciaDe(id)).toEqual({
        cantidad: '10.000',
        valor: '87.00',
        costo_promedio: '8.7000',
      });
    });

    it('General sin factura y Simplificado: Inventario 100 contra Bancos 100', async () => {
      for (const n of [a, s]) {
        const id = await nuevoProducto(n);
        const res = await comprar(n, {
          medioPago: 'BANCO',
          lineas: [{ idProducto: id, cantidad: '4', importe: '100' }],
        }).expect(201);
        expect(res.body).toMatchObject({
          totalIva: '0.00',
          totalNeto: '100.00',
          proveedor: null,
        });
        expect(await asientoDe(res.body.idCompra)).toEqual([
          {
            codigo_sistema: 'INVENTARIO',
            id_producto: id,
            debe: '100.00',
            haber: '0.00',
          },
          {
            codigo_sistema: 'BANCOS',
            id_producto: null,
            debe: '0.00',
            haber: '100.00',
          },
        ]);
      }
    });

    it('Simplificado con factura → 400; número de factura sin factura → 400', async () => {
      const id = await nuevoProducto(s);
      const res = await comprar(s, {
        conFactura: true,
        lineas: [{ idProducto: id, cantidad: '1', importe: '10' }],
      }).expect(400);
      expect(res.body.message).toContain('no tiene crédito fiscal');
      await comprar(a, {
        numeroFactura: '1',
        lineas: [{ idProducto: id, cantidad: '1', importe: '10' }],
      }).expect(400);
    });

    it('varios productos con centavos: IVA del total por mayor resto y el asiento cuadra', async () => {
      const ids = [
        await nuevoProducto(a),
        await nuevoProducto(a),
        await nuevoProducto(a),
      ];
      const res = await comprar(a, {
        conFactura: true,
        lineas: ids.map((idProducto) => ({
          idProducto,
          cantidad: '3',
          importe: '33.33',
        })),
      }).expect(201);
      expect(res.body.lineas.map((l: Fila) => l.iva)).toEqual([
        '4.34',
        '4.33',
        '4.33',
      ]);
      expect(res.body).toMatchObject({
        totalBruto: '99.99',
        totalIva: '13.00',
        totalNeto: '86.99',
      });
      const lineas = (await asientoDe(res.body.idCompra))!;
      const suma = (k: 'debe' | 'haber') =>
        lineas.reduce((t, l) => t + Number(l[k]), 0).toFixed(2);
      expect(suma('debe')).toBe('99.99');
      expect(suma('haber')).toBe('99.99');
    });

    it('el importe entra exacto: 300 u. por 100,00 → bruto 100,00', async () => {
      const id = await nuevoProducto(a);
      const res = await comprar(a, {
        lineas: [{ idProducto: id, cantidad: '300', importe: '100' }],
      }).expect(201);
      expect(res.body).toMatchObject({ totalBruto: '100.00' });
      expect(res.body.lineas[0]).toMatchObject({
        unidad: expect.stringMatching(/^(UNIDAD|KILOGRAMO|LITRO|METRO)$/),
        precioUnitario: '0.3333',
        bruto: '100.00',
      });
    });

    it('el régimen de su fecha (decisión 15): General en noviembre, Simplificado desde diciembre', async () => {
      const c = await crearNegocioDePrueba(ds, 'Tienda C', {
        fechaInicio: INICIO,
      });
      const duenoC = await crearUsuarioDePrueba(ds, { negocio: c });
      const nc = await prepararNegocioNucleo(ds, c, duenoC.idUsuario);
      tokens.set(nc.idNegocio, await login(duenoC));
      const id = await nuevoProducto(nc);
      const noviembre = await comprar(nc, {
        fecha: '2026-11-15',
        conFactura: true,
        lineas: [{ idProducto: id, cantidad: '1', importe: '100' }],
      }).expect(201);
      await http()
        .post('/api/negocio/regimen')
        .set(como(tk(nc)))
        .send({ regimen: 'SIMPLIFICADO', fechaDesde: '2026-12-01' })
        .expect(201);
      const diciembre = await comprar(nc, {
        fecha: '2026-12-02',
        lineas: [{ idProducto: id, cantidad: '1', importe: '100' }],
      }).expect(201);
      expect(noviembre.body.regimen.codigo).toBe('GENERAL');
      expect(diciembre.body.regimen.codigo).toBe('SIMPLIFICADO');
      await comprar(nc, {
        fecha: '2026-12-03',
        conFactura: true,
        lineas: [{ idProducto: id, cantidad: '1', importe: '100' }],
      }).expect(400);
    });

    it('proveedor: uno inactivo o de otro negocio → 404', async () => {
      const id = await nuevoProducto(a);
      await comprar(a, {
        idProveedor: b.idProveedor,
        lineas: [{ idProducto: id, cantidad: '1', importe: '1' }],
      }).expect(404);
      const idPersona = await insertar(ds, 'persona', {
        id_negocio: a.idNegocio,
        tipo: 'JURIDICA',
        nombre: 'Proveedor inactivo',
      });
      const inactivo = await insertar(ds, 'proveedor', {
        id_negocio: a.idNegocio,
        id_persona: idPersona,
        id_estado: 0,
      });
      await comprar(a, {
        idProveedor: inactivo,
        lineas: [{ idProducto: id, cantidad: '1', importe: '1' }],
      }).expect(404);
    });

    it('PEPS: la compra crea su lote con el neto', async () => {
      const id = await nuevoProducto(p);
      await comprar(p, {
        conFactura: true,
        lineas: [{ idProducto: id, cantidad: '4', importe: '100' }],
      }).expect(201);
      const [lote] = await ds.query<Fila[]>(
        'SELECT cantidad_inicial, costo_unitario, valor_inicial FROM lote WHERE id_producto = $1',
        [id],
      );
      expect(lote).toEqual({
        cantidad_inicial: '4.000',
        costo_unitario: '21.7500',
        valor_inicial: '87.00',
      });
    });

    it('clave de envío (decisión 212): el reenvío → 200 sin otra entrada ni otro asiento; la de otro usuario → 400', async () => {
      const id = await nuevoProducto(a);
      const claveEnvio = randomUUID();
      const cuerpo = {
        claveEnvio,
        lineas: [{ idProducto: id, cantidad: '4', importe: '40' }],
      };
      const primera = await comprar(a, cuerpo).expect(201);
      const segunda = await comprar(a, {
        ...cuerpo,
        lineas: [{ idProducto: id, cantidad: '9', importe: '90' }],
      }).expect(200);
      expect(segunda.body).toEqual(primera.body);
      expect(await existenciaDe(id)).toMatchObject({ cantidad: '4.000' });
      const [{ n: asientos }] = await ds.query<{ n: string }[]>(
        'SELECT count(*) AS n FROM asiento WHERE id_compra = $1',
        [primera.body.idCompra],
      );
      expect(Number(asientos)).toBe(1);
      const otro = await crearUsuarioDePrueba(ds, { negocio: negocioA });
      const res = await http()
        .post('/api/compras')
        .set(como(await login(otro)))
        .send({
          fecha: '2026-11-10',
          conFactura: false,
          medioPago: 'EFECTIVO',
          ...cuerpo,
        })
        .expect(400);
      expect(res.body.message).toBe(
        'La clave de envío ya se usó en otra compra.',
      );
      await comprar(a, {
        claveEnvio: 'no-es-uuid',
        lineas: cuerpo.lineas,
      }).expect(400);
    });

    it('cantidad 0, fraccionaria por unidad o un producto repetido → 400', async () => {
      const id = await nuevoProducto(a);
      await comprar(a, {
        lineas: [{ idProducto: id, cantidad: '0', importe: '1' }],
      }).expect(400);
      await comprar(a, {
        lineas: [{ idProducto: id, cantidad: '1.5', importe: '1' }],
      }).expect(400);
      await comprar(a, {
        lineas: [
          { idProducto: id, cantidad: '1', importe: '1' },
          { idProducto: id, cantidad: '1', importe: '1' },
        ],
      }).expect(400);
    });
  });

  describe('anulación (decisiones 55, 56, 191, 194 y 203)', () => {
    it('kardex y asiento inversos, existencia en 0, usuario, motivo y bitácora', async () => {
      const id = await nuevoProducto(a);
      const compra = await comprar(a, {
        conFactura: true,
        lineas: [{ idProducto: id, cantidad: '2', importe: '50' }],
      }).expect(201);
      const idCompra = compra.body.idCompra as number;
      const res = await anular(a, idCompra).expect(201);
      expect(res.body).toMatchObject({
        anulado: true,
        motivoAnulacion: 'Se cargó dos veces',
        usuarioAnulacion: { idUsuario: a.idUsuario },
      });
      expect(await asientoDe(idCompra, 'REVERSION')).toEqual([
        {
          codigo_sistema: 'INVENTARIO',
          id_producto: id,
          debe: '0.00',
          haber: '43.50',
        },
        {
          codigo_sistema: 'CREDITO_FISCAL_IVA',
          id_producto: null,
          debe: '0.00',
          haber: '6.50',
        },
        {
          codigo_sistema: 'CAJA',
          id_producto: null,
          debe: '50.00',
          haber: '0.00',
        },
      ]);
      expect(await existenciaDe(id)).toMatchObject({
        cantidad: '0.000',
        valor: '0.00',
      });
      const [bitacora] = await ds.query<Fila[]>(
        `SELECT detalle FROM bitacora WHERE evento = 'ANULACION_DOCUMENTO' AND id_negocio = $1
          AND detalle->>'documento' = 'COMPRA' AND detalle->>'id' = $2`,
        [a.idNegocio, String(idCompra)],
      );
      expect(bitacora.detalle).toEqual({
        documento: 'COMPRA',
        id: idCompra,
        numero: compra.body.numero,
        fecha: '2026-11-10',
      });
      const otraVez = await anular(a, idCompra).expect(400);
      expect(otraVez.body.message).toBe('Ya se anuló la compra.');
    });

    it('rechazada tras una venta; anulada la venta, la compra se anula (decisión 194)', async () => {
      const id = await nuevoProducto(a);
      const compra = await comprar(a, {
        lineas: [{ idProducto: id, cantidad: '5', importe: '50' }],
      }).expect(201);
      const idVenta = await insertar(ds, 'venta', filaVenta(a));
      const lineaVenta = await insertar(
        ds,
        'venta_detalle',
        filaVentaDetalle(a, idVenta, { id_producto: id }),
      );
      await http()
        .post('/api/prueba-inventario/mover')
        .set(como(tk(a)))
        .send({
          fecha: '2026-11-11',
          movimientos: [
            {
              tipo: 'SALIDA',
              idProducto: id,
              cantidad: '1',
              origen: { tipo: 'VENTA_DETALLE', id: lineaVenta },
            },
          ],
        })
        .expect(201);
      const rechazo = await anular(a, compra.body.idCompra).expect(400);
      expect(rechazo.body.message).toContain(
        'tuvo salidas después de esta entrada',
      );
      await http()
        .post('/api/prueba-inventario/anular')
        .set(como(tk(a)))
        .send({
          fechaOriginal: '2026-11-11',
          idProductos: [id],
          origenes: [{ tipo: 'VENTA_DETALLE', id: lineaVenta }],
        })
        .expect(201);
      await anular(a, compra.body.idCompra).expect(201);
      expect(await existenciaDe(id)).toMatchObject({
        cantidad: '0.000',
        valor: '0.00',
      });
    });

    it('una anulación que caería en otro mes → 400', async () => {
      const id = await nuevoProducto(a);
      const noviembre = await comprar(a, {
        fecha: '2026-11-25',
        lineas: [{ idProducto: id, cantidad: '1', importe: '5' }],
      }).expect(201);
      await comprar(a, {
        fecha: '2026-12-01',
        lineas: [{ idProducto: id, cantidad: '1', importe: '5' }],
      }).expect(201);
      const res = await anular(a, noviembre.body.idCompra).expect(400);
      expect(res.body.message).toContain('ajuste de inventario');
    });

    it('valor cero: una compra bonificada no tiene asiento y se anula', async () => {
      const id = await nuevoProducto(a);
      const res = await comprar(a, {
        lineas: [{ idProducto: id, cantidad: '2', importe: '0' }],
      }).expect(201);
      expect(await asientoDe(res.body.idCompra)).toBeNull();
      await anular(a, res.body.idCompra).expect(201);
    });
  });

  describe('lecturas y permisos', () => {
    it('la lista filtra por proveedor y no trae anuladas salvo que se pidan', async () => {
      const lista = await http()
        .get(`/api/compras?desde=2026-11-01&idProveedor=${a.idProveedor}`)
        .set(como(tk(a)))
        .expect(200);
      expect(lista.body.items.length).toBeGreaterThan(0);
      expect(
        lista.body.items.every(
          (c: Fila) => (c.proveedor as Fila).idProveedor === a.idProveedor,
        ),
      ).toBe(true);
      const sin = await http()
        .get('/api/compras?desde=2026-11-01')
        .set(como(tk(a)))
        .expect(200);
      const con = await http()
        .get('/api/compras?desde=2026-11-01&incluirAnulados=true')
        .set(como(tk(a)))
        .expect(200);
      expect(sin.body.items.every((c: Fila) => c.anulado === false)).toBe(true);
      expect(con.body.total).toBeGreaterThan(sin.body.total);
    });

    it('ver_costos (decisión 205): sin él no salen montos; sí proveedor, factura y cantidades', async () => {
      const empleado = await crearUsuarioConPermisos(ds, negocioA, [
        'compras.ver',
      ]);
      const token = await login(empleado);
      const [{ id_compra: idCompra }] = await ds.query<{ id_compra: number }[]>(
        `SELECT id_compra FROM compra WHERE id_negocio = $1 AND con_factura ORDER BY id_compra LIMIT 1`,
        [a.idNegocio],
      );
      const res = await http()
        .get(`/api/compras/${idCompra}`)
        .set(como(token))
        .expect(200);
      expect(res.body).toMatchObject({
        conFactura: true,
        medioPago: 'EFECTIVO',
      });
      for (const campo of [
        'totalBruto',
        'totalIva',
        'totalNeto',
        'totalDescuento',
      ]) {
        expect(res.body).not.toHaveProperty(campo);
      }
      for (const linea of res.body.lineas as Fila[]) {
        expect(linea).toHaveProperty('cantidad');
        for (const campo of [
          'precioUnitario',
          'bruto',
          'descuento',
          'iva',
          'neto',
          'costoUnitario',
        ]) {
          expect(linea).not.toHaveProperty(campo);
        }
      }
      const lista = await http()
        .get('/api/compras?desde=2026-11-01')
        .set(como(token))
        .expect(200);
      expect(lista.body.items[0]).not.toHaveProperty('totalBruto');
      await http()
        .post('/api/compras')
        .set(como(token))
        .send({
          fecha: '2026-11-10',
          conFactura: false,
          medioPago: 'EFECTIVO',
          lineas: [],
        })
        .expect(403);
    });
  });

  describe('aislamiento A/B', () => {
    it('B no lista, no obtiene ni anula una compra de A (404)', async () => {
      const id = await nuevoProducto(a);
      const deA = await comprar(a, {
        fecha: '2026-12-05',
        lineas: [{ idProducto: id, cantidad: '1', importe: '1' }],
      }).expect(201);
      await http()
        .get(`/api/compras/${deA.body.idCompra}`)
        .set(como(tk(b)))
        .expect(404);
      await anular(b, deA.body.idCompra).expect(404);
      const lista = await http()
        .get('/api/compras?desde=2026-11-01')
        .set(como(tk(b)))
        .expect(200);
      expect(
        lista.body.items.some((c: Fila) => c.idCompra === deA.body.idCompra),
      ).toBe(false);
    });

    it('una compra de B con un producto de A → 409 y no queda nada', async () => {
      const id = await nuevoProducto(a);
      const antes = Number(
        (
          await ds.query<{ n: string }[]>(
            'SELECT count(*) AS n FROM compra WHERE id_negocio = $1',
            [b.idNegocio],
          )
        )[0].n,
      );
      await comprar(b, {
        lineas: [{ idProducto: id, cantidad: '1', importe: '1' }],
      }).expect(409);
      expect(
        Number(
          (
            await ds.query<{ n: string }[]>(
              'SELECT count(*) AS n FROM compra WHERE id_negocio = $1',
              [b.idNegocio],
            )
          )[0].n,
        ),
      ).toBe(antes);
    });
  });
});

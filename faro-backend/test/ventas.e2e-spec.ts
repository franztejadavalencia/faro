import { randomUUID } from 'crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { RelojFijo } from '../src/common/reloj/reloj-fijo';
import { RequestContextService } from '../src/common/services/request-context.service';
import { esRepetido } from '../src/common/utils/envio-repetido.util';
import { Negocio } from '../src/plataforma/entities/negocio.entity';
import { VentaService } from '../src/ventas/services/venta.service';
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
  UsuarioDePrueba,
} from './utils/usuarios-de-prueba';

type Fila = Record<string, unknown>;
const INICIO = '2026-11-01';
const HOY = '2026-12-20';

/** Ventas del POS y resumidas con kardex, asiento, clave de envío y anulación (D10, spec §4.6). */
describe('Ventas (e2e)', () => {
  let app: NestExpressApplication;
  let ds: DataSource;
  let a: NegocioNucleo; // General, PPP
  let s: NegocioNucleo; // Simplificado
  let p: NegocioNucleo; // General, PEPS
  let b: NegocioNucleo;
  let negocioA: Negocio;
  let empleadoA: UsuarioDePrueba;
  let tokenEmpleadoA: string;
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

  const pos = (token: string, cuerpo: Fila) =>
    http()
      .post('/api/pos/ventas')
      .set(como(token))
      .send({ claveEnvio: randomUUID(), medioPago: 'EFECTIVO', ...cuerpo });
  const resumida = (token: string, cuerpo: Fila) =>
    http()
      .post('/api/ventas')
      .set(como(token))
      .send({ fecha: '2026-12-10', medioPago: 'EFECTIVO', ...cuerpo });
  const anular = (token: string, id: number) =>
    http()
      .post(`/api/ventas/${id}/anular`)
      .set(como(token))
      .send({ motivo: 'Cobro equivocado' });
  const obtener = (token: string, id: number) =>
    http().get(`/api/ventas/${id}`).set(como(token));

  const nuevoProducto = async (
    n: NegocioNucleo,
    precio: number | string = 10,
  ) => {
    const [{ id_linea: idLinea }] = await ds.query<{ id_linea: number }[]>(
      'SELECT id_linea FROM linea WHERE id_negocio = $1 LIMIT 1',
      [n.idNegocio],
    );
    return insertar(ds, 'producto', {
      id_negocio: n.idNegocio,
      id_linea: idLinea,
      codigo: `V-${++codigo}`,
      nombre: `Producto ${codigo}`,
      precio_venta: precio,
    });
  };
  /** Stock por una compra sin factura: el costo unitario es importe / cantidad. */
  const comprar = (
    n: NegocioNucleo,
    idProducto: number,
    cantidad: string,
    importe: string,
    fecha = '2026-12-01',
  ) =>
    http()
      .post('/api/compras')
      .set(como(tk(n)))
      .send({
        fecha,
        conFactura: false,
        medioPago: 'EFECTIVO',
        lineas: [{ idProducto, cantidad, importe }],
      })
      .expect(201);
  /** Un producto nuevo con stock: 100 u. a costo 6 (precio 10). */
  const conStock = async (
    n: NegocioNucleo,
    opciones: {
      precio?: number | string;
      cantidad?: string;
      importe?: string;
    } = {},
  ) => {
    const id = await nuevoProducto(n, opciones.precio ?? 10);
    await comprar(n, id, opciones.cantidad ?? '100', opciones.importe ?? '600');
    return id;
  };

  const asientosDe = (idVenta: number) =>
    ds.query<Fila[]>(
      `SELECT id_asiento, tipo, fecha::text AS fecha FROM asiento WHERE id_venta = $1 ORDER BY id_asiento`,
      [idVenta],
    );
  const lineasDeAsiento = (idAsiento: unknown) =>
    ds.query<Fila[]>(
      `SELECT c.codigo_sistema, l.id_producto, l.debe, l.haber
         FROM asiento_detalle l JOIN cuenta c ON c.id_cuenta = l.id_cuenta
        WHERE l.id_asiento = $1 ORDER BY l.id_asiento_detalle`,
      [idAsiento],
    );
  const existenciaDe = async (idProducto: number) =>
    (
      await ds.query<Fila[]>(
        'SELECT cantidad, valor FROM existencia WHERE id_producto = $1',
        [idProducto],
      )
    )[0];
  const kardexDe = (idProducto: number) =>
    ds.query<Fila[]>(
      `SELECT tipo, id_lote, cantidad, valor, saldo_cantidad, saldo_valor, fecha::text AS fecha,
              id_kardex_movimiento_revertido IS NOT NULL AS inversa
         FROM kardex_movimiento WHERE id_producto = $1 AND id_venta_detalle IS NOT NULL
        ORDER BY id_kardex_movimiento`,
      [idProducto],
    );
  const contar = async (sql: string, parametros: unknown[]) =>
    Number((await ds.query<{ n: string }[]>(sql, parametros))[0].n);
  const ventasDe = (n: NegocioNucleo) =>
    contar('SELECT count(*) AS n FROM venta WHERE id_negocio = $1', [
      n.idNegocio,
    ]);
  const correlativoVenta = (n: NegocioNucleo) =>
    contar(
      `SELECT ultimo_numero AS n FROM correlativo WHERE id_negocio = $1 AND tipo_documento = 'VENTA'`,
      [n.idNegocio],
    );
  /** Todas las claves de un objeto, a cualquier profundidad. */
  const claves = (valor: unknown): string[] =>
    Array.isArray(valor)
      ? valor.flatMap(claves)
      : valor !== null && typeof valor === 'object'
        ? Object.entries(valor).flatMap(([k, v]) => [k, ...claves(v)])
        : [];

  beforeAll(async () => {
    app = await crearApp([], { reloj: new RelojFijo(HOY) });
    ds = app.get(DataSource);
    await limpiarBase(ds);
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
    const conA = await preparar('Tienda A');
    a = conA.n;
    negocioA = conA.negocio;
    await ds.query('UPDATE negocio SET nit = $1 WHERE id_negocio = $2', [
      '1234567019',
      a.idNegocio,
    ]);
    s = (await preparar('Tienda S', { regimen: 'SIMPLIFICADO' })).n;
    p = (await preparar('Tienda P', { metodoValuacion: 'PEPS' })).n;
    b = (await preparar('Tienda B')).n;
    empleadoA = await crearUsuarioDePrueba(ds, {
      negocio: negocioA,
      rol: 'EMPLEADO',
      nombre: 'Cajera',
    });
    tokenEmpleadoA = await login(empleadoA);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('registrar (decisiones 170, 172, 173 y 200)', () => {
    it('POS General de 100 con costo 60: comprobante, kardex y un asiento con venta y costo', async () => {
      const id = await conStock(a);
      const res = await pos(tk(a), {
        lineas: [{ idProducto: id, cantidad: '10' }],
      }).expect(201);
      expect(res.body).toMatchObject({
        negocio: { nombre: 'Tienda A', nit: '1234567019' },
        fecha: HOY,
        cajero: { idUsuario: a.idUsuario },
        medioPago: 'EFECTIVO',
        lineas: [
          {
            idProducto: id,
            cantidad: '10.000',
            precioUnitario: '10.0000',
            importe: '100.00',
          },
        ],
        total: '100.00',
        anulado: false,
      });
      expect(Number.isNaN(Date.parse(res.body.horaRegistro))).toBe(false);
      expect(claves(res.body)).not.toContain('costo');
      expect(claves(res.body)).not.toContain('totalCosto');

      const idVenta = res.body.idVenta as number;
      const venta = await obtener(tk(a), idVenta).expect(200);
      expect(venta.body).toMatchObject({
        tipo: 'POS',
        regimen: { codigo: 'GENERAL' },
        vendedor: { idUsuario: a.idUsuario },
        totalBruto: '100.00',
        totalIva: '13.00',
        totalIt: '3.00',
        totalNeto: '84.00',
        totalCosto: '60.00',
        lineas: [
          {
            bruto: '100.00',
            iva: '13.00',
            it: '3.00',
            neto: '84.00',
            costo: '60.00',
          },
        ],
      });

      const asientos = await asientosDe(idVenta);
      expect(asientos).toHaveLength(1);
      expect(asientos[0]).toMatchObject({ tipo: 'AUTOMATICO', fecha: HOY });
      expect(await lineasDeAsiento(asientos[0].id_asiento)).toEqual([
        {
          codigo_sistema: 'CAJA',
          id_producto: null,
          debe: '100.00',
          haber: '0.00',
        },
        {
          codigo_sistema: 'IT_GASTO',
          id_producto: id,
          debe: '3.00',
          haber: '0.00',
        },
        {
          codigo_sistema: 'VENTAS',
          id_producto: id,
          debe: '0.00',
          haber: '87.00',
        },
        {
          codigo_sistema: 'DEBITO_FISCAL_IVA',
          id_producto: null,
          debe: '0.00',
          haber: '13.00',
        },
        {
          codigo_sistema: 'IT_POR_PAGAR',
          id_producto: null,
          debe: '0.00',
          haber: '3.00',
        },
        {
          codigo_sistema: 'COSTO_VENTAS',
          id_producto: id,
          debe: '60.00',
          haber: '0.00',
        },
        {
          codigo_sistema: 'INVENTARIO',
          id_producto: id,
          debe: '0.00',
          haber: '60.00',
        },
      ]);
      expect(await kardexDe(id)).toEqual([
        {
          tipo: 'SALIDA',
          id_lote: null,
          cantidad: '10.000',
          valor: '60.00',
          saldo_cantidad: '90.000',
          saldo_valor: '540.00',
          fecha: HOY,
          inversa: false,
        },
      ]);
    });

    it('Simplificado con BANCO: Bancos / Ventas 100 [p] y el costo', async () => {
      const id = await conStock(s);
      const res = await resumida(tk(s), {
        medioPago: 'BANCO',
        lineas: [{ idProducto: id, cantidad: '10', importe: '100' }],
      }).expect(201);
      expect(res.body).toMatchObject({
        tipo: 'RESUMEN',
        regimen: { codigo: 'SIMPLIFICADO' },
        totalIva: '0.00',
        totalIt: '0.00',
        totalNeto: '100.00',
        totalCosto: '60.00',
      });
      const [asiento] = await asientosDe(res.body.idVenta);
      expect(await lineasDeAsiento(asiento.id_asiento)).toEqual([
        {
          codigo_sistema: 'BANCOS',
          id_producto: null,
          debe: '100.00',
          haber: '0.00',
        },
        {
          codigo_sistema: 'VENTAS',
          id_producto: id,
          debe: '0.00',
          haber: '100.00',
        },
        {
          codigo_sistema: 'COSTO_VENTAS',
          id_producto: id,
          debe: '60.00',
          haber: '0.00',
        },
        {
          codigo_sistema: 'INVENTARIO',
          id_producto: id,
          debe: '0.00',
          haber: '60.00',
        },
      ]);
    });

    it('varios productos con centavos: IVA e IT por mayor resto y el asiento cuadra', async () => {
      const ids = [await conStock(a), await conStock(a), await conStock(a)];
      const res = await resumida(tk(a), {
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
        totalIt: '3.00',
        totalNeto: '83.99',
        totalCosto: '54.00',
      });
      expect(res.body.lineas[0].precioUnitario).toBe('11.1100');
      expect(res.body.lineas[0].unidad).toMatch(
        /^(UNIDAD|KILOGRAMO|LITRO|METRO)$/,
      );
      const [asiento] = await asientosDe(res.body.idVenta);
      const lineas = await lineasDeAsiento(asiento.id_asiento);
      const suma = (k: 'debe' | 'haber') =>
        lineas.reduce((t, l) => t + Number(l[k]), 0).toFixed(2);
      expect(suma('debe')).toBe('156.99');
      expect(suma('haber')).toBe('156.99');
    });

    it('sin stock → 400 y no queda nada (ni el correlativo)', async () => {
      const id = await conStock(a, { cantidad: '2', importe: '12' });
      const ventas = await ventasDe(a);
      const correlativo = await correlativoVenta(a);
      const res = await pos(tk(a), {
        lineas: [{ idProducto: id, cantidad: '3' }],
      }).expect(400);
      expect(res.body.message).toContain('No hay stock suficiente');
      await resumida(tk(a), {
        lineas: [{ idProducto: id, cantidad: '3', importe: '30' }],
      }).expect(400);
      expect(await ventasDe(a)).toBe(ventas);
      expect(await correlativoVenta(a)).toBe(correlativo);
      expect(await existenciaDe(id)).toEqual({
        cantidad: '2.000',
        valor: '12.00',
      });
    });

    it('cantidad 0, fraccionaria por unidad o un producto repetido → 400', async () => {
      const id = await conStock(a);
      for (const lineas of [
        [{ idProducto: id, cantidad: '0' }],
        [{ idProducto: id, cantidad: '1.5' }],
        [
          { idProducto: id, cantidad: '1' },
          { idProducto: id, cantidad: '1' },
        ],
      ]) {
        await pos(tk(a), { lineas }).expect(400);
      }
    });

    it('PEPS: una venta que cruza dos lotes deja dos filas de kardex y el costo exacto', async () => {
      const id = await nuevoProducto(p);
      await comprar(p, id, '5', '50', '2026-12-01');
      await comprar(p, id, '5', '75', '2026-12-02');
      const res = await resumida(tk(p), {
        fecha: '2026-12-05',
        lineas: [{ idProducto: id, cantidad: '7', importe: '140' }],
      }).expect(201);
      expect(res.body.lineas[0].costo).toBe('80.00');
      expect(res.body.totalCosto).toBe('80.00');
      const kardex = await kardexDe(id);
      expect(kardex.map((k) => [k.tipo, k.cantidad, k.valor])).toEqual([
        ['SALIDA', '5.000', '50.00'],
        ['SALIDA', '2.000', '30.00'],
      ]);
      expect(kardex[0].id_lote).not.toBe(kardex[1].id_lote);

      // La anulación repone los lotes exactos.
      await anular(tk(p), res.body.idVenta).expect(201);
      const lotes = await ds.query<Fila[]>(
        'SELECT cantidad_saldo, valor_saldo FROM lote WHERE id_producto = $1 ORDER BY id_lote',
        [id],
      );
      expect(lotes).toEqual([
        { cantidad_saldo: '5.000', valor_saldo: '50.00' },
        { cantidad_saldo: '5.000', valor_saldo: '75.00' },
      ]);
      expect(await existenciaDe(id)).toEqual({
        cantidad: '10.000',
        valor: '125.00',
      });
    });
  });

  describe('POS (decisión 206) y resumida (decisión 207)', () => {
    it('POS: la fecha es la del Reloj y el precio es el del catálogo; un precio o una fecha del cliente → 400', async () => {
      const id = await conStock(a, { precio: '3.33' });
      const res = await pos(tk(a), {
        lineas: [{ idProducto: id, cantidad: '3' }],
      }).expect(201);
      expect(res.body).toMatchObject({
        fecha: HOY,
        lineas: [{ precioUnitario: '3.3300', importe: '9.99' }],
        total: '9.99',
      });
      // `forbidNonWhitelisted`: el POS no recibe precio ni fecha.
      const conPrecio = await pos(tk(a), {
        lineas: [{ idProducto: id, cantidad: '1', precio: '1.00' }],
      }).expect(400);
      expect(JSON.stringify(conPrecio.body.message)).toContain('precio');
      await pos(tk(a), {
        fecha: '2026-12-01',
        lineas: [{ idProducto: id, cantidad: '1' }],
      }).expect(400);
      // Sin clave, o una que no es UUID → 400.
      await http()
        .post('/api/pos/ventas')
        .set(como(tk(a)))
        .send({
          medioPago: 'EFECTIVO',
          lineas: [{ idProducto: id, cantidad: '1' }],
        })
        .expect(400);
      await pos(tk(a), {
        claveEnvio: 'no-es-uuid',
        lineas: [{ idProducto: id, cantidad: '1' }],
      }).expect(400);
    });

    it('el precio cambiado vale desde que se guarda', async () => {
      const id = await conStock(a);
      await ds.query(
        'UPDATE producto SET precio_venta = 12.5 WHERE id_producto = $1',
        [id],
      );
      const res = await pos(tk(a), {
        lineas: [{ idProducto: id, cantidad: '2' }],
      }).expect(201);
      expect(res.body.total).toBe('25.00');
    });

    it('resumida con fecha y vendedor elegidos; un vendedor de otro negocio o inactivo → 404', async () => {
      const id = await conStock(a, { cantidad: '400', importe: '2400' });
      const res = await resumida(tk(a), {
        fecha: '2026-12-08',
        idUsuario: empleadoA.idUsuario,
        lineas: [{ idProducto: id, cantidad: '300', importe: '100' }],
      }).expect(201);
      expect(res.body).toMatchObject({
        fecha: '2026-12-08',
        tipo: 'RESUMEN',
        vendedor: { idUsuario: empleadoA.idUsuario, nombre: 'Cajera Prueba' },
        totalBruto: '100.00',
        lineas: [{ precioUnitario: '0.3333', bruto: '100.00' }],
      });
      const [{ id_usuario: duenoB }] = await ds.query<{ id_usuario: number }[]>(
        'SELECT id_usuario FROM usuario WHERE id_negocio = $1 LIMIT 1',
        [b.idNegocio],
      );
      await resumida(tk(a), {
        idUsuario: duenoB,
        lineas: [{ idProducto: id, cantidad: '1', importe: '10' }],
      }).expect(404);
      const inactivo = await crearUsuarioDePrueba(ds, {
        negocio: negocioA,
        rol: 'EMPLEADO',
      });
      await ds.query('UPDATE usuario SET id_estado = 0 WHERE id_usuario = $1', [
        inactivo.idUsuario,
      ]);
      await resumida(tk(a), {
        idUsuario: inactivo.idUsuario,
        lineas: [{ idProducto: id, cantidad: '1', importe: '10' }],
      }).expect(404);
    });

    it('resumida con una fecha futura → 400', async () => {
      const id = await conStock(a);
      await resumida(tk(a), {
        fecha: '2026-12-21',
        lineas: [{ idProducto: id, cantidad: '1', importe: '10' }],
      }).expect(400);
    });
  });

  describe('envíos con clave (decisiones 119, 208 y 209)', () => {
    it('POS: el reenvío con la misma clave → 200 con la misma venta, sin otra salida ni otro asiento', async () => {
      const id = await conStock(a);
      const claveEnvio = randomUUID();
      const cuerpo = {
        claveEnvio,
        lineas: [{ idProducto: id, cantidad: '4' }],
      };
      const primera = await pos(tk(a), cuerpo).expect(201);
      const existencia = await existenciaDe(id);
      const ventas = await ventasDe(a);
      const segunda = await pos(tk(a), cuerpo).expect(200);
      expect(segunda.body).toEqual(primera.body);
      // La primera venta guardada manda: otro carrito con la misma clave también la devuelve.
      await pos(tk(a), {
        claveEnvio,
        lineas: [{ idProducto: id, cantidad: '1' }],
      }).expect(200);
      expect(await ventasDe(a)).toBe(ventas);
      expect(await existenciaDe(id)).toEqual(existencia);
      expect(await kardexDe(id)).toHaveLength(1);
      expect(await asientosDe(primera.body.idVenta)).toHaveLength(1);
    });

    it('la clave de otro usuario o de otro tipo → 400', async () => {
      const id = await conStock(a);
      const claveEnvio = randomUUID();
      await pos(tk(a), {
        claveEnvio,
        lineas: [{ idProducto: id, cantidad: '1' }],
      }).expect(201);
      const otro = await pos(tokenEmpleadoA, {
        claveEnvio,
        lineas: [{ idProducto: id, cantidad: '1' }],
      }).expect(400);
      expect(otro.body.message).toBe(
        'La clave de envío ya se usó en otra venta.',
      );
      // La clave de una venta del POS en una resumida (decisión 208).
      await resumida(tk(a), {
        claveEnvio,
        lineas: [{ idProducto: id, cantidad: '1', importe: '10' }],
      }).expect(400);
    });

    it('resumida con clave: el reenvío → 200 sin duplicar; sin clave se registra como siempre', async () => {
      const id = await conStock(a);
      const cuerpo = {
        claveEnvio: randomUUID(),
        lineas: [{ idProducto: id, cantidad: '2', importe: '20' }],
      };
      const primera = await resumida(tk(a), cuerpo).expect(201);
      const segunda = await resumida(tk(a), cuerpo).expect(200);
      expect(segunda.body.idVenta).toBe(primera.body.idVenta);
      expect(segunda.body).toHaveProperty('totalCosto'); // el Dueño ve costos
      expect(await kardexDe(id)).toHaveLength(1);
      expect(await asientosDe(primera.body.idVenta)).toHaveLength(1);
      const sinClave = {
        lineas: [{ idProducto: id, cantidad: '1', importe: '10' }],
      };
      await resumida(tk(a), sinClave).expect(201);
      await resumida(tk(a), sinClave).expect(201);
      expect(await kardexDe(id)).toHaveLength(3);
    });

    /**
     * Dos envíos a la vez con la misma clave, por el servicio y con la existencia retenida (como
     * en D8): los dos pasan la búsqueda de la clave y esperan en la existencia. El segundo choca
     * con `uq_venta_clave_envio` (o se queda sin el stock que el primero vendió), revierte entero y
     * devuelve la venta del primero.
     */
    const dosALaVez = async (idProducto: number) => {
      const servicio = app.get(VentaService);
      const contexto = app.get(RequestContextService);
      const sesion = { idUsuario: a.idUsuario, idNegocio: a.idNegocio };
      const claveEnvio = randomUUID();
      const vender = () =>
        contexto.ejecutarConContexto(sesion, () =>
          servicio.registrarPos({
            claveEnvio,
            medioPago: 'EFECTIVO',
            lineas: [{ idProducto, cantidad: '1' }],
          }),
        );
      const retiene = ds.createQueryRunner();
      await retiene.connect();
      await retiene.startTransaction();
      let resultados: PromiseSettledResult<{ idVenta: number }>[];
      try {
        await retiene.query(
          'SELECT 1 FROM existencia WHERE id_producto = $1 FOR UPDATE',
          [idProducto],
        );
        const ambas = Promise.allSettled([vender(), vender()]);
        let esperando = 0;
        for (let i = 0; i < 50 && esperando < 2; i++) {
          const [{ n }] = await ds.query<{ n: string }[]>(
            `SELECT count(*) AS n FROM pg_stat_activity
              WHERE datname = current_database() AND wait_event_type = 'Lock'`,
          );
          esperando = Number(n);
          if (esperando < 2)
            await new Promise((listo) => setTimeout(listo, 100));
        }
        expect(esperando).toBe(2);
        await retiene.rollbackTransaction();
        resultados = await ambas;
      } finally {
        if (retiene.isTransactionActive) await retiene.rollbackTransaction();
        await retiene.release();
      }
      expect(resultados.map((r) => r.status)).toEqual([
        'fulfilled',
        'fulfilled',
      ]);
      const [x, y] = resultados.map(
        (r) => (r as PromiseFulfilledResult<{ idVenta: number }>).value,
      );
      expect(x.idVenta).toBe(y.idVenta);
      expect([esRepetido(x), esRepetido(y)].sort()).toEqual([false, true]);
      expect(
        await contar(
          'SELECT count(*) AS n FROM venta WHERE id_negocio = $1 AND clave_envio = $2',
          [a.idNegocio, claveEnvio],
        ),
      ).toBe(1);
      expect(await kardexDe(idProducto)).toHaveLength(1);
      expect(await asientosDe(x.idVenta)).toHaveLength(1);
    };

    it('dos envíos a la vez con la misma clave: el segundo choca con el índice y devuelve la venta', async () => {
      await dosALaVez(await conStock(a));
    });

    it('dos envíos a la vez con stock para uno: el segundo no responde «sin stock», devuelve la venta', async () => {
      await dosALaVez(await conStock(a, { cantidad: '1', importe: '6' }));
    });
  });

  describe('anulación (decisiones 55, 56, 191, 194 y 203)', () => {
    it('repone el stock, asiento inverso con la fecha de la anulación, bitácora; dos veces → 400', async () => {
      const id = await conStock(a);
      const venta = await resumida(tk(a), {
        fecha: '2026-12-05',
        lineas: [{ idProducto: id, cantidad: '10', importe: '100' }],
      }).expect(201);
      const idVenta = venta.body.idVenta as number;
      await comprar(a, id, '1', '6', '2026-12-12');
      const res = await anular(tk(a), idVenta).expect(201);
      expect(res.body).toMatchObject({
        anulado: true,
        motivoAnulacion: 'Cobro equivocado',
        usuarioAnulacion: { idUsuario: a.idUsuario },
      });
      expect(await existenciaDe(id)).toEqual({
        cantidad: '101.000',
        valor: '606.00',
      });
      const kardex = await kardexDe(id);
      expect(kardex[1]).toMatchObject({
        tipo: 'ENTRADA',
        cantidad: '10.000',
        valor: '60.00',
        fecha: '2026-12-12',
        inversa: true,
      });
      const asientos = await asientosDe(idVenta);
      expect(asientos.map((x) => [x.tipo, x.fecha])).toEqual([
        ['AUTOMATICO', '2026-12-05'],
        ['REVERSION', '2026-12-12'],
      ]);
      expect(await lineasDeAsiento(asientos[1].id_asiento)).toEqual([
        {
          codigo_sistema: 'CAJA',
          id_producto: null,
          debe: '0.00',
          haber: '100.00',
        },
        {
          codigo_sistema: 'IT_GASTO',
          id_producto: id,
          debe: '0.00',
          haber: '3.00',
        },
        {
          codigo_sistema: 'VENTAS',
          id_producto: id,
          debe: '87.00',
          haber: '0.00',
        },
        {
          codigo_sistema: 'DEBITO_FISCAL_IVA',
          id_producto: null,
          debe: '13.00',
          haber: '0.00',
        },
        {
          codigo_sistema: 'IT_POR_PAGAR',
          id_producto: null,
          debe: '3.00',
          haber: '0.00',
        },
        {
          codigo_sistema: 'COSTO_VENTAS',
          id_producto: id,
          debe: '0.00',
          haber: '60.00',
        },
        {
          codigo_sistema: 'INVENTARIO',
          id_producto: id,
          debe: '60.00',
          haber: '0.00',
        },
      ]);
      const [bitacora] = await ds.query<Fila[]>(
        `SELECT detalle FROM bitacora WHERE evento = 'ANULACION_DOCUMENTO' AND id_negocio = $1
          AND detalle->>'documento' = 'VENTA' AND detalle->>'id' = $2`,
        [a.idNegocio, String(idVenta)],
      );
      expect(bitacora.detalle).toEqual({
        documento: 'VENTA',
        id: idVenta,
        numero: venta.body.numero,
        fecha: '2026-12-12',
      });
      const otraVez = await anular(tk(a), idVenta).expect(400);
      expect(otraVez.body.message).toBe('Ya se anuló la venta.');
    });

    it('rechazada si caería en otro mes (decisión 55)', async () => {
      const id = await nuevoProducto(a);
      await comprar(a, id, '10', '60', '2026-11-20');
      const noviembre = await resumida(tk(a), {
        fecha: '2026-11-25',
        lineas: [{ idProducto: id, cantidad: '1', importe: '10' }],
      }).expect(201);
      await comprar(a, id, '1', '6', '2026-12-01');
      const res = await anular(tk(a), noviembre.body.idVenta).expect(400);
      expect(res.body.message).toContain('ajuste de inventario');
    });

    it('una venta anulada no bloquea la anulación de su compra (decisión 194)', async () => {
      const id = await nuevoProducto(a);
      const compra = await comprar(a, id, '5', '50', '2026-12-03');
      const venta = await resumida(tk(a), {
        fecha: '2026-12-04',
        lineas: [{ idProducto: id, cantidad: '1', importe: '10' }],
      }).expect(201);
      const rechazo = await http()
        .post(`/api/compras/${compra.body.idCompra}/anular`)
        .set(como(tk(a)))
        .send({ motivo: 'Duplicada' })
        .expect(400);
      expect(rechazo.body.message).toContain(
        'tuvo salidas después de esta entrada',
      );
      await anular(tk(a), venta.body.idVenta).expect(201);
      await http()
        .post(`/api/compras/${compra.body.idCompra}/anular`)
        .set(como(tk(a)))
        .send({ motivo: 'Duplicada' })
        .expect(201);
      expect(await existenciaDe(id)).toEqual({
        cantidad: '0.000',
        valor: '0.00',
      });
    });

    it('valor cero: un regalo sin costo no tiene asiento y se anula', async () => {
      const id = await conStock(a, { precio: 0, cantidad: '2', importe: '0' });
      const res = await pos(tk(a), {
        lineas: [{ idProducto: id, cantidad: '1' }],
      }).expect(201);
      expect(await asientosDe(res.body.idVenta)).toEqual([]);
      await anular(tk(a), res.body.idVenta).expect(201);
    });

    it('el Empleado no anula (sin ventas.anular) → 403', async () => {
      const id = await conStock(a);
      const res = await pos(tokenEmpleadoA, {
        lineas: [{ idProducto: id, cantidad: '1' }],
      }).expect(201);
      await anular(tokenEmpleadoA, res.body.idVenta).expect(403);
    });
  });

  describe('listado (spec §4.6)', () => {
    let l: NegocioNucleo;
    let vendedorL: UsuarioDePrueba;
    let tokenVendedorL: string;
    const listar = (consulta: string, token = tk(l)) =>
      http().get(`/api/ventas${consulta}`).set(como(token)).expect(200);

    beforeAll(async () => {
      const negocio = await crearNegocioDePrueba(ds, 'Tienda L', {
        fechaInicio: INICIO,
      });
      const dueno = await crearUsuarioDePrueba(ds, { negocio });
      l = await prepararNegocioNucleo(ds, negocio, dueno.idUsuario);
      tokens.set(l.idNegocio, await login(dueno));
      vendedorL = await crearUsuarioDePrueba(ds, { negocio, rol: 'EMPLEADO' });
      tokenVendedorL = await login(vendedorL);
      const id = await conStock(l);
      // Hoy: dos del POS del Dueño (una se anula) y una del Empleado.
      await pos(tk(l), { lineas: [{ idProducto: id, cantidad: '1' }] }).expect(
        201,
      );
      const anulada = await pos(tk(l), {
        lineas: [{ idProducto: id, cantidad: '2' }],
      }).expect(201);
      await pos(tokenVendedorL, {
        lineas: [{ idProducto: id, cantidad: '3' }],
      }).expect(201);
      await anular(tk(l), anulada.body.idVenta).expect(201);
      // Antes en el mes: una resumida del Empleado, cargada por el Dueño.
      const otro = await conStock(l);
      await resumida(tk(l), {
        fecha: '2026-12-10',
        idUsuario: vendedorL.idUsuario,
        lineas: [{ idProducto: otro, cantidad: '5', importe: '45.50' }],
      }).expect(201);
    });

    it('por defecto, hoy y sin anuladas; con el resumen de todo el filtro', async () => {
      const res = await listar('');
      expect(res.body.items.map((v: Fila) => [v.fecha, v.tipo])).toEqual([
        [HOY, 'POS'],
        [HOY, 'POS'],
      ]);
      expect(res.body.items[0]).toMatchObject({
        cantidadLineas: 1,
        vendedor: { idUsuario: vendedorL.idUsuario },
        totalBruto: '30.00',
        totalNeto: '25.20',
      });
      expect(res.body.resumen).toEqual({
        cantidad: 2,
        totalBruto: '40.00',
        totalNeto: '33.60',
      });
    });

    it('incluirAnulados muestra la anulada, pero el resumen no la cuenta', async () => {
      const res = await listar('?incluirAnulados=true');
      expect(res.body.total).toBe(3);
      expect(res.body.items.some((v: Fila) => v.anulado === true)).toBe(true);
      expect(res.body.resumen.cantidad).toBe(2);
    });

    it('el mes, por empleado y por tipo', async () => {
      const mes = await listar('?desde=2026-12-01&hasta=2026-12-20');
      expect(mes.body.total).toBe(3);
      expect(mes.body.resumen).toEqual({
        cantidad: 3,
        totalBruto: '85.50',
        totalNeto: '71.81',
      });
      const delEmpleado = await listar(
        `?desde=2026-12-01&idUsuario=${vendedorL.idUsuario}`,
      );
      expect(delEmpleado.body.items.map((v: Fila) => v.tipo)).toEqual([
        'POS',
        'RESUMEN',
      ]);
      expect(delEmpleado.body.resumen.totalBruto).toBe('75.50');
      const delDueno = await listar(
        `?desde=2026-12-01&idUsuario=${l.idUsuario}`,
      );
      expect(delDueno.body.resumen.cantidad).toBe(1);
      const resumidas = await listar('?desde=2026-12-01&tipo=RESUMEN');
      expect(resumidas.body.items).toHaveLength(1);
      expect(resumidas.body.items[0].fecha).toBe('2026-12-10');
      await http()
        .get('/api/ventas?desde=2026-12-20&hasta=2026-12-01')
        .set(como(tk(l)))
        .expect(400);
    });

    it('sin ventas.ver_costos (el Empleado) no salen costo ni totalCosto', async () => {
      const lista = await listar('?desde=2026-12-01', tokenVendedorL);
      expect(lista.body.items[0]).toHaveProperty('totalNeto');
      expect(claves(lista.body)).not.toContain('totalCosto');
      const id = lista.body.items[0].idVenta as number;
      const venta = await obtener(tokenVendedorL, id).expect(200);
      expect(venta.body.lineas[0]).toHaveProperty('neto');
      expect(claves(venta.body)).not.toContain('costo');
      expect(claves(venta.body)).not.toContain('totalCosto');
      const delDueno = await obtener(tk(l), id).expect(200);
      expect(delDueno.body).toHaveProperty('totalCosto');
      expect(delDueno.body.lineas[0]).toHaveProperty('costo');
    });

    it('el comprobante se reimprime con pos.ver y no trae costos; una resumida no tiene comprobante (404)', async () => {
      const lista = await listar('?desde=2026-12-01');
      const delPos = lista.body.items.find((v: Fila) => v.tipo === 'POS');
      const deResumen = lista.body.items.find(
        (v: Fila) => v.tipo === 'RESUMEN',
      );
      const comprobante = await http()
        .get(`/api/pos/ventas/${delPos.idVenta}`)
        .set(como(tokenVendedorL))
        .expect(200);
      expect(comprobante.body).toMatchObject({
        negocio: { nombre: 'Tienda L', nit: null },
        idVenta: delPos.idVenta,
      });
      expect(comprobante.body.lineas[0].unidad).toMatch(
        /^(UNIDAD|KILOGRAMO|LITRO|METRO)$/,
      );
      expect(claves(comprobante.body)).not.toContain('costo');
      expect(claves(comprobante.body)).not.toContain('totalCosto');
      await http()
        .get(`/api/pos/ventas/${deResumen.idVenta}`)
        .set(como(tk(l)))
        .expect(404);
    });
  });

  describe('aislamiento A/B', () => {
    it('B no lista, no obtiene, no reimprime ni anula una venta de A (404)', async () => {
      const id = await conStock(a);
      const deA = await pos(tk(a), {
        lineas: [{ idProducto: id, cantidad: '1' }],
      }).expect(201);
      const idVenta = deA.body.idVenta as number;
      await obtener(tk(b), idVenta).expect(404);
      await http()
        .get(`/api/pos/ventas/${idVenta}`)
        .set(como(tk(b)))
        .expect(404);
      await anular(tk(b), idVenta).expect(404);
      const lista = await http()
        .get('/api/ventas?desde=2026-11-01')
        .set(como(tk(b)))
        .expect(200);
      expect(lista.body.items.some((v: Fila) => v.idVenta === idVenta)).toBe(
        false,
      );
    });

    it('una venta de B con un producto de A → 409 y no queda nada', async () => {
      const id = await conStock(a);
      const antes = await ventasDe(b);
      await pos(tk(b), { lineas: [{ idProducto: id, cantidad: '1' }] }).expect(
        409,
      );
      expect(await ventasDe(b)).toBe(antes);
    });

    it('la misma clave en A y en B son dos ventas distintas', async () => {
      const claveEnvio = randomUUID();
      const deA = await pos(tk(a), {
        claveEnvio,
        lineas: [{ idProducto: await conStock(a), cantidad: '1' }],
      }).expect(201);
      const deB = await pos(tk(b), {
        claveEnvio,
        lineas: [{ idProducto: await conStock(b), cantidad: '1' }],
      }).expect(201);
      expect(deB.body.idVenta).not.toBe(deA.body.idVenta);
    });
  });
});

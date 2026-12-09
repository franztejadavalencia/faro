import { BadRequestException } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { RelojFijo } from '../src/common/reloj/reloj-fijo';
import { RequestContextService } from '../src/common/services/request-context.service';
import { AjusteInventarioService } from '../src/inventario/services/ajuste-inventario.service';
import { crearApp } from './utils/crear-app';
import { limpiarBase } from './utils/limpiar-base';
import { ModuloInventarioPrueba } from './utils/controlador-inventario-prueba';
import {
  filaCompra,
  filaCompraDetalle,
  insertar,
  NegocioNucleo,
  prepararNegocioNucleo,
} from './utils/nucleo-de-prueba';
import {
  crearNegocioDePrueba,
  crearUsuarioDePrueba,
} from './utils/usuarios-de-prueba';

type Fila = Record<string, unknown>;
const INICIO = '2026-11-01';

/** Inventario inicial, ajustes, stock valorado y kardex (D8, spec §4.3 y §4.5). */
describe('Ajustes de inventario (e2e)', () => {
  let app: NestExpressApplication;
  let ds: DataSource;
  let a: NegocioNucleo; // PPP
  let p: NegocioNucleo; // PEPS
  let b: NegocioNucleo;
  const tokens = new Map<number, string>();
  let tokenEmpleadoA: string;
  let codigo = 0;

  const http = () => request(app.getHttpServer());
  const como = (token: string) => ({ Authorization: `Bearer ${token}` });
  const tk = (n: NegocioNucleo) => tokens.get(n.idNegocio)!;
  const crear = (n: NegocioNucleo, cuerpo: object) =>
    http()
      .post('/api/ajustes-inventario')
      .set(como(tk(n)))
      .send(cuerpo);
  const anular = (n: NegocioNucleo, id: number, motivo = 'Error de carga') =>
    http()
      .post(`/api/ajustes-inventario/${id}/anular`)
      .set(como(tk(n)))
      .send({ motivo });
  const inicial = (n: NegocioNucleo, lineas: object[]) =>
    crear(n, { tipo: 'INICIAL', motivo: 'Inventario inicial', lineas });
  const ajuste = (
    n: NegocioNucleo,
    tipo: string,
    fecha: string,
    lineas: object[],
  ) => crear(n, { tipo, fecha, motivo: `${tipo} de prueba`, lineas });

  const nuevoProducto = async (n: NegocioNucleo, unidad = 'UNIDAD') => {
    const [{ id_linea: idLinea }] = await ds.query<{ id_linea: number }[]>(
      'SELECT id_linea FROM linea WHERE id_negocio = $1 LIMIT 1',
      [n.idNegocio],
    );
    return insertar(ds, 'producto', {
      id_negocio: n.idNegocio,
      id_linea: idLinea,
      codigo: `A-${++codigo}`,
      nombre: `Artículo ${codigo}`,
      unidad,
      precio_venta: 10,
    });
  };
  const asientoDe = async (idAjuste: number, tipo = 'AUTOMATICO') => {
    const [asiento] = await ds.query<Fila[]>(
      `SELECT id_asiento, fecha::text AS fecha FROM asiento WHERE id_ajuste_inventario = $1 AND tipo = $2`,
      [idAjuste, tipo],
    );
    if (!asiento) return null;
    const lineas = await ds.query<Fila[]>(
      `SELECT c.codigo_sistema, l.id_producto, l.debe, l.haber
         FROM asiento_detalle l JOIN cuenta c ON c.id_cuenta = l.id_cuenta
        WHERE l.id_asiento = $1 ORDER BY l.id_asiento_detalle`,
      [asiento.id_asiento],
    );
    return { fecha: asiento.fecha, lineas };
  };
  const existenciaDe = async (idProducto: number) =>
    (
      await ds.query<Fila[]>(
        'SELECT cantidad, valor, costo_promedio FROM existencia WHERE id_producto = $1',
        [idProducto],
      )
    )[0];
  const contar = async (tabla: string, n: NegocioNucleo) =>
    Number(
      (
        await ds.query<{ n: string }[]>(
          `SELECT count(*) AS n FROM ${tabla} WHERE id_negocio = $1`,
          [n.idNegocio],
        )
      )[0].n,
    );

  beforeAll(async () => {
    app = await crearApp([ModuloInventarioPrueba], {
      reloj: new RelojFijo('2026-12-20'),
    });
    ds = app.get(DataSource);
    await limpiarBase(ds);
    const login = async (u: { usuario: string; clave: string }) =>
      (
        await http()
          .post('/api/auth/login')
          .send({ usuario: u.usuario, clave: u.clave })
          .expect(200)
      ).body.token as string;
    const preparar = async (nombre: string, metodo: 'PPP' | 'PEPS') => {
      const negocio = await crearNegocioDePrueba(ds, nombre, {
        metodoValuacion: metodo,
        fechaInicio: INICIO,
      });
      const dueno = await crearUsuarioDePrueba(ds, { negocio });
      const n = await prepararNegocioNucleo(ds, negocio, dueno.idUsuario);
      tokens.set(n.idNegocio, await login(dueno));
      return { n, negocio };
    };
    const conA = await preparar('Tienda A', 'PPP');
    a = conA.n;
    p = (await preparar('Tienda PEPS', 'PEPS')).n;
    b = (await preparar('Tienda B', 'PPP')).n;
    tokenEmpleadoA = await login(
      await crearUsuarioDePrueba(ds, {
        negocio: conA.negocio,
        rol: 'EMPLEADO',
      }),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  describe('inventario inicial (decisiones 178 y 202)', () => {
    it('Inventario [p] / Capital con fecha fecha_inicio, kardex y existencia', async () => {
      const id = await nuevoProducto(a);
      const res = await inicial(a, [
        { idProducto: id, cantidad: '10', costoUnitario: '6' },
      ]).expect(201);
      expect(res.body).toMatchObject({
        fecha: INICIO,
        tipo: 'INICIAL',
        anulado: false,
        totalValor: '60.00',
        lineas: [
          {
            idProducto: id,
            signo: 1,
            cantidad: '10.000',
            costoUnitario: '6.0000',
            valor: '60.00',
          },
        ],
      });
      expect(await asientoDe(res.body.idAjusteInventario)).toEqual({
        fecha: INICIO,
        lineas: [
          {
            codigo_sistema: 'INVENTARIO',
            id_producto: id,
            debe: '60.00',
            haber: '0.00',
          },
          {
            codigo_sistema: 'CAPITAL',
            id_producto: null,
            debe: '0.00',
            haber: '60.00',
          },
        ],
      });
      expect(await existenciaDe(id)).toEqual({
        cantidad: '10.000',
        valor: '60.00',
        costo_promedio: '6.0000',
      });
    });

    it('dos iniciales en tandas; el mismo producto en otro inicial vigente → 400; anulado, se recarga', async () => {
      const [x, y] = [await nuevoProducto(a), await nuevoProducto(a)];
      const primero = await inicial(a, [
        { idProducto: x, cantidad: '2', costoUnitario: '5' },
      ]).expect(201);
      const segundo = await inicial(a, [
        { idProducto: y, cantidad: '3', costoUnitario: '4' },
      ]).expect(201);
      expect(segundo.body.numero).toBe(primero.body.numero + 1);
      const repetido = await inicial(a, [
        { idProducto: x, cantidad: '1', costoUnitario: '5' },
      ]).expect(400);
      expect(repetido.body.message).toContain(
        'Ya están en un inventario inicial vigente',
      );
      await anular(a, primero.body.idAjusteInventario).expect(201);
      await inicial(a, [
        { idProducto: x, cantidad: '4', costoUnitario: '5' },
      ]).expect(201);
      expect(await existenciaDe(x)).toMatchObject({
        cantidad: '4.000',
        valor: '20.00',
      });
    });

    it('A1: una compra el mismo día de inicio y después un inicial del producto → 400', async () => {
      const id = await nuevoProducto(a);
      const idCompra = await insertar(
        ds,
        'compra',
        filaCompra(a, { fecha: INICIO }),
      );
      const linea = await insertar(
        ds,
        'compra_detalle',
        filaCompraDetalle(a, idCompra, { id_producto: id }),
      );
      await http()
        .post('/api/prueba-inventario/mover')
        .set(como(tk(a)))
        .send({
          fecha: INICIO,
          movimientos: [
            {
              tipo: 'ENTRADA',
              idProducto: id,
              cantidad: '1',
              valor: '5.00',
              costoUnitario: '5',
              origen: { tipo: 'COMPRA_DETALLE', id: linea },
            },
          ],
        })
        .expect(201);
      const res = await inicial(a, [
        { idProducto: id, cantidad: '1', costoUnitario: '5' },
      ]).expect(400);
      expect(res.body.message).toContain(
        'Cárguelos con un sobrante o un conteo',
      );
    });

    it('el inicial exige el costo unitario y no acepta otra fecha', async () => {
      const id = await nuevoProducto(a);
      await inicial(a, [{ idProducto: id, cantidad: '1' }]).expect(400);
      await crear(a, {
        tipo: 'INICIAL',
        fecha: '2026-11-05',
        motivo: 'x',
        lineas: [{ idProducto: id, cantidad: '1', costoUnitario: '1' }],
      }).expect(400);
    });
  });

  describe('merma, sobrante y conteo', () => {
    let x: number;
    beforeAll(async () => {
      x = await nuevoProducto(a);
      await inicial(a, [
        { idProducto: x, cantidad: '10', costoUnitario: '6' },
      ]).expect(201);
    });

    it('merma: Pérdidas [p] / Inventario [p] al costo de la valuación', async () => {
      const res = await ajuste(a, 'MERMA', '2026-11-10', [
        { idProducto: x, cantidad: '2' },
      ]).expect(201);
      expect(res.body.lineas[0]).toMatchObject({
        unidad: expect.stringMatching(/^(UNIDAD|KILOGRAMO|LITRO|METRO)$/),
        signo: -1,
        cantidad: '2.000',
        costoUnitario: '6.0000',
        valor: '12.00',
      });
      expect((await asientoDe(res.body.idAjusteInventario))!.lineas).toEqual([
        {
          codigo_sistema: 'PERDIDAS_INVENTARIO',
          id_producto: x,
          debe: '12.00',
          haber: '0.00',
        },
        {
          codigo_sistema: 'INVENTARIO',
          id_producto: x,
          debe: '0.00',
          haber: '12.00',
        },
      ]);
    });

    it('sobrante: con costo indicado y con el costo vigente', async () => {
      const conCosto = await ajuste(a, 'SOBRANTE', '2026-11-11', [
        { idProducto: x, cantidad: '1', costoUnitario: '7' },
      ]).expect(201);
      expect(conCosto.body.lineas[0]).toMatchObject({
        signo: 1,
        valor: '7.00',
      });
      // Stock 9 por 55,00: promedio 6,1111.
      const vigente = await ajuste(a, 'SOBRANTE', '2026-11-11', [
        { idProducto: x, cantidad: '1' },
      ]).expect(201);
      expect(vigente.body.lineas[0]).toMatchObject({
        costoUnitario: '6.1111',
        valor: '6.11',
      });
      expect(
        (await asientoDe(vigente.body.idAjusteInventario))!.lineas[1],
      ).toMatchObject({
        codigo_sistema: 'SOBRANTES',
        haber: '6.11',
      });
    });

    it('conteo (decisión 199): la cantidad contada da una entrada y una salida en un asiento', async () => {
      const y = await nuevoProducto(a);
      await inicial(a, [
        { idProducto: y, cantidad: '5', costoUnitario: '2' },
      ]).expect(201);
      const stockX = new Number(
        (await existenciaDe(x)).cantidad as string,
      ).valueOf();
      const res = await ajuste(a, 'CONTEO', '2026-11-12', [
        { idProducto: x, cantidad: String(stockX + 1) },
        { idProducto: y, cantidad: '4' },
      ]).expect(201);
      expect(
        res.body.lineas.map((l: Fila) => [l.idProducto, l.signo, l.cantidad]),
      ).toEqual([
        [x, 1, '1.000'],
        [y, -1, '1.000'],
      ]);
      expect(
        (await asientoDe(res.body.idAjusteInventario))!.lineas,
      ).toHaveLength(4);
      const igual = await ajuste(a, 'CONTEO', '2026-11-12', [
        { idProducto: y, cantidad: '4' },
      ]).expect(400);
      expect(igual.body.message).toBe(
        'El conteo coincide con el stock: no hay diferencias que ajustar.',
      );
    });

    it('una salida sin stock → 400 y no queda nada', async () => {
      const antes = [
        await contar('ajuste_inventario', a),
        await contar('asiento', a),
      ];
      const res = await ajuste(a, 'ROTURA', '2026-11-13', [
        { idProducto: x, cantidad: '1000' },
      ]).expect(400);
      expect(res.body.message).toContain('No hay stock suficiente');
      expect([
        await contar('ajuste_inventario', a),
        await contar('asiento', a),
      ]).toEqual(antes);
    });

    it('cantidad fraccionaria de un producto por unidad, o un producto repetido → 400', async () => {
      await ajuste(a, 'MERMA', '2026-11-13', [
        { idProducto: x, cantidad: '0.5' },
      ]).expect(400);
      await ajuste(a, 'MERMA', '2026-11-13', [
        { idProducto: x, cantidad: '1' },
        { idProducto: x, cantidad: '1' },
      ]).expect(400);
    });
  });

  describe('costo cero (decisión 201)', () => {
    it('sin costo vigente → 400; con "0" explícito entra sin asiento y su anulación pasa', async () => {
      const id = await nuevoProducto(a);
      const sinCosto = await ajuste(a, 'SOBRANTE', '2026-11-14', [
        { idProducto: id, cantidad: '2' },
      ]).expect(400);
      expect(sinCosto.body.message).toMatch(
        /^Indique el costo unitario de «Artículo \d+»: no tiene costo vigente\.$/,
      );
      const cero = await ajuste(a, 'SOBRANTE', '2026-11-14', [
        { idProducto: id, cantidad: '2', costoUnitario: '0' },
      ]).expect(201);
      expect(await asientoDe(cero.body.idAjusteInventario)).toBeNull();
      await anular(a, cero.body.idAjusteInventario).expect(201);
      expect(await existenciaDe(id)).toMatchObject({
        cantidad: '0.000',
        valor: '0.00',
      });
    });
  });

  describe('anulación (decisiones 55, 56, 191, 194, 195 y 203)', () => {
    it('kardex y asiento inversos con la fecha de la anulación, usuario, motivo y bitácora', async () => {
      const id = await nuevoProducto(a);
      await inicial(a, [
        { idProducto: id, cantidad: '5', costoUnitario: '3' },
      ]).expect(201);
      const merma = await ajuste(a, 'MERMA', '2026-11-15', [
        { idProducto: id, cantidad: '1' },
      ]).expect(201);
      // Un movimiento posterior del producto corre la fecha de la anulación (decisión 55).
      await ajuste(a, 'SOBRANTE', '2026-11-18', [
        { idProducto: id, cantidad: '1', costoUnitario: '3' },
      ]).expect(201);
      const idMerma = merma.body.idAjusteInventario as number;
      const res = await anular(a, idMerma, 'Se contó mal').expect(201);
      expect(res.body).toMatchObject({
        anulado: true,
        motivoAnulacion: 'Se contó mal',
        usuarioAnulacion: { idUsuario: a.idUsuario },
      });
      expect(typeof res.body.usuarioAnulacion.nombre).toBe('string');
      const inverso = await asientoDe(idMerma, 'REVERSION');
      expect(inverso).toEqual({
        fecha: '2026-11-18',
        lineas: [
          {
            codigo_sistema: 'PERDIDAS_INVENTARIO',
            id_producto: id,
            debe: '0.00',
            haber: '3.00',
          },
          {
            codigo_sistema: 'INVENTARIO',
            id_producto: id,
            debe: '3.00',
            haber: '0.00',
          },
        ],
      });
      expect(await existenciaDe(id)).toMatchObject({
        cantidad: '6.000',
        valor: '18.00',
      });
      const [bitacora] = await ds.query<Fila[]>(
        `SELECT detalle FROM bitacora WHERE evento = 'ANULACION_DOCUMENTO' AND id_negocio = $1
          AND detalle->>'id' = $2`,
        [a.idNegocio, String(idMerma)],
      );
      expect(bitacora.detalle).toEqual({
        documento: 'AJUSTE_INVENTARIO',
        id: idMerma,
        numero: merma.body.numero,
        fecha: '2026-11-18',
      });
      const otraVez = await anular(a, idMerma).expect(400);
      expect(otraVez.body.message).toBe('Ya se anuló el ajuste.');
    });

    it('una entrada con salidas posteriores → 400 (decisión 194)', async () => {
      const id = await nuevoProducto(a);
      const entrada = await inicial(a, [
        { idProducto: id, cantidad: '3', costoUnitario: '2' },
      ]).expect(201);
      await ajuste(a, 'MERMA', '2026-11-16', [
        { idProducto: id, cantidad: '1' },
      ]).expect(201);
      const res = await anular(a, entrada.body.idAjusteInventario).expect(400);
      expect(res.body.message).toContain(
        'tuvo salidas después de esta entrada',
      );
    });

    it('una anulación que caería en otro mes → 400 con el ajuste de inventario', async () => {
      const id = await nuevoProducto(a);
      const noviembre = await ajuste(a, 'SOBRANTE', '2026-11-20', [
        { idProducto: id, cantidad: '1', costoUnitario: '2' },
      ]).expect(201);
      await ajuste(a, 'SOBRANTE', '2026-12-02', [
        { idProducto: id, cantidad: '1', costoUnitario: '2' },
      ]).expect(201);
      const res = await anular(a, noviembre.body.idAjusteInventario).expect(
        400,
      );
      expect(res.body.message).toContain('ajuste de inventario');
    });

    it('dos anulaciones a la vez: una pasa y la otra espera la cabecera y responde 400', async () => {
      const id = await nuevoProducto(a);
      const sobrante = await ajuste(a, 'SOBRANTE', '2026-12-03', [
        { idProducto: id, cantidad: '1', costoUnitario: '2' },
      ]).expect(201);
      const servicio = app.get(AjusteInventarioService);
      const contexto = app.get(RequestContextService);
      const sesion = { idUsuario: a.idUsuario, idNegocio: a.idNegocio };
      const anularDirecto = () =>
        contexto.ejecutarConContexto(sesion, () =>
          servicio.anular(
            sobrante.body.idAjusteInventario as number,
            'Duplicado',
          ),
        );
      // Una transacción aparte retiene la existencia: las dos anulaciones avanzan hasta chocar
      // (la primera, en la existencia; la segunda, en la cabecera) y solo entonces se suelta.
      // Sin el FOR UPDATE de la cabecera, las dos pasarían la lectura de «no anulado».
      const retiene = ds.createQueryRunner();
      await retiene.connect();
      await retiene.startTransaction();
      let resultados: PromiseSettledResult<unknown>[];
      try {
        await retiene.query(
          'SELECT 1 FROM existencia WHERE id_producto = $1 FOR UPDATE',
          [id],
        );
        const ambas = Promise.allSettled([anularDirecto(), anularDirecto()]);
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
      const rechazos = resultados.filter((r) => r.status === 'rejected');
      expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(
        1,
      );
      expect(rechazos).toHaveLength(1);
      expect((rechazos[0] as PromiseRejectedResult).reason).toBeInstanceOf(
        BadRequestException,
      );
      expect(
        Number(
          (
            await ds.query<{ n: string }[]>(
              `SELECT count(*) AS n FROM asiento WHERE id_ajuste_inventario = $1 AND tipo = 'REVERSION'`,
              [sobrante.body.idAjusteInventario],
            )
          )[0].n,
        ),
      ).toBe(1);
    });
  });

  describe('kardex y stock valorado', () => {
    it('PEPS: el kardex muestra el saldo anterior y una fila por lote consumido', async () => {
      const id = await nuevoProducto(p);
      await inicial(p, [
        { idProducto: id, cantidad: '3', costoUnitario: '10' },
      ]).expect(201);
      await ajuste(p, 'SOBRANTE', '2026-11-05', [
        { idProducto: id, cantidad: '2', costoUnitario: '12' },
      ]).expect(201);
      const merma = await ajuste(p, 'MERMA', '2026-11-06', [
        { idProducto: id, cantidad: '4' },
      ]).expect(201);
      expect(merma.body.lineas[0]).toMatchObject({
        valor: '42.00',
        costoUnitario: '10.5000',
      });
      const res = await http()
        .get(`/api/inventario/kardex/${id}?desde=2026-11-05&hasta=2026-11-30`)
        .set(como(tk(p)))
        .expect(200);
      expect(res.body.producto.unidad).toMatch(
        /^(UNIDAD|KILOGRAMO|LITRO|METRO)$/,
      );
      expect(res.body.saldoAnterior).toEqual({
        cantidad: '3.000',
        valor: '30.00',
      });
      expect(
        res.body.items.map((k: Fila) => [
          k.tipo,
          k.cantidad,
          k.costoUnitario,
          k.valor,
          k.saldoCantidad,
          k.saldoValor,
          (k.documento as Fila).tipo,
        ]),
      ).toEqual([
        [
          'ENTRADA',
          '2.000',
          '12.0000',
          '24.00',
          '5.000',
          '54.00',
          'AJUSTE_INVENTARIO',
        ],
        [
          'SALIDA',
          '3.000',
          '10.0000',
          '30.00',
          '2.000',
          '24.00',
          'AJUSTE_INVENTARIO',
        ],
        [
          'SALIDA',
          '1.000',
          '12.0000',
          '12.00',
          '1.000',
          '12.00',
          'AJUSTE_INVENTARIO',
        ],
      ]);
      expect(res.body.items[2].documento.numero).toBe(merma.body.numero);
    });

    it('stock valorado: bajo mínimo y el valor total del inventario', async () => {
      const id = await nuevoProducto(b);
      await inicial(b, [
        { idProducto: id, cantidad: '2', costoUnitario: '5' },
      ]).expect(201);
      await ds.query(
        'UPDATE producto SET stock_minimo = 3 WHERE id_producto = $1',
        [id],
      );
      const res = await http()
        .get('/api/inventario/stock?soloBajoMinimo=true')
        .set(como(tk(b)))
        .expect(200);
      expect(res.body.items).toEqual([
        expect.objectContaining({
          idProducto: id,
          unidad: expect.stringMatching(/^(UNIDAD|KILOGRAMO|LITRO|METRO)$/),
          stock: '2.000',
          stockMinimo: '3.000',
          bajoMinimo: true,
          costoPromedio: '5.0000',
          valor: '10.00',
        }),
      ]);
      const todo = await http()
        .get('/api/inventario/stock')
        .set(como(tk(b)))
        .expect(200);
      const [{ total }] = await ds.query<{ total: string }[]>(
        'SELECT COALESCE(SUM(valor), 0)::numeric(14,2)::text AS total FROM existencia WHERE id_negocio = $1',
        [b.idNegocio],
      );
      expect(todo.body.totalValor).toBe(total);
    });

    it('ver_costos: el Empleado ve cantidades sin costos ni valores, y no ve ajustes', async () => {
      const stock = await http()
        .get('/api/inventario/stock')
        .set(como(tokenEmpleadoA))
        .expect(200);
      expect(stock.body).not.toHaveProperty('totalValor');
      expect(stock.body.items[0]).toHaveProperty('stock');
      expect(stock.body.items[0]).not.toHaveProperty('costoPromedio');
      expect(stock.body.items[0]).not.toHaveProperty('valor');
      const [{ id_producto: id }] = await ds.query<{ id_producto: number }[]>(
        'SELECT id_producto FROM kardex_movimiento WHERE id_negocio = $1 LIMIT 1',
        [a.idNegocio],
      );
      const kardex = await http()
        .get(`/api/inventario/kardex/${id}?desde=2026-11-01`)
        .set(como(tokenEmpleadoA))
        .expect(200);
      expect(kardex.body.saldoAnterior).not.toHaveProperty('valor');
      for (const k of kardex.body.items as Fila[]) {
        expect(k).toHaveProperty('saldoCantidad');
        expect(k).not.toHaveProperty('costoUnitario');
        expect(k).not.toHaveProperty('valor');
        expect(k).not.toHaveProperty('saldoValor');
      }
      await http()
        .get('/api/ajustes-inventario')
        .set(como(tokenEmpleadoA))
        .expect(403);
    });

    it('la lista de ajustes filtra por fecha y no trae anulados salvo que se pidan', async () => {
      const res = await http()
        .get('/api/ajustes-inventario?desde=2026-11-01&hasta=2026-11-30')
        .set(como(tk(a)))
        .expect(200);
      expect(res.body.items.every((x: Fila) => x.anulado === false)).toBe(true);
      const conAnulados = await http()
        .get(
          '/api/ajustes-inventario?desde=2026-11-01&hasta=2026-11-30&incluirAnulados=true',
        )
        .set(como(tk(a)))
        .expect(200);
      expect(conAnulados.body.total).toBeGreaterThan(res.body.total);
    });
  });

  describe('aislamiento A/B', () => {
    it('B no obtiene ni anula un ajuste de A, ni ve el kardex de su producto (404)', async () => {
      const id = await nuevoProducto(a);
      const deA = await ajuste(a, 'SOBRANTE', '2026-12-04', [
        { idProducto: id, cantidad: '1', costoUnitario: '1' },
      ]).expect(201);
      await http()
        .get(`/api/ajustes-inventario/${deA.body.idAjusteInventario}`)
        .set(como(tk(b)))
        .expect(404);
      await anular(b, deA.body.idAjusteInventario).expect(404);
      await http()
        .get(`/api/inventario/kardex/${id}`)
        .set(como(tk(b)))
        .expect(404);
      const lista = await http()
        .get('/api/ajustes-inventario?desde=2026-12-01')
        .set(como(tk(b)))
        .expect(200);
      expect(
        lista.body.items.some(
          (x: Fila) => x.idAjusteInventario === deA.body.idAjusteInventario,
        ),
      ).toBe(false);
    });

    it('un ajuste de B con un producto de A → 409 (FK compuesta) y no queda nada', async () => {
      const id = await nuevoProducto(a);
      const antes = await contar('ajuste_inventario', b);
      await ajuste(b, 'SOBRANTE', '2026-12-04', [
        { idProducto: id, cantidad: '1', costoUnitario: '1' },
      ]).expect(409);
      expect(await contar('ajuste_inventario', b)).toBe(antes);
    });
  });
});

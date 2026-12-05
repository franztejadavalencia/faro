import { ConflictException } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource, EntityManager } from 'typeorm';
import { Decimal } from 'decimal.js';
import { MENSAJE_ERROR_INTERNO } from '../src/common/filters/excepciones.filter';
import { RelojFijo } from '../src/common/reloj/reloj-fijo';
import { RequestContextService } from '../src/common/services/request-context.service';
import { AsientoService } from '../src/contabilidad/services/asiento.service';
import type { AsientoConstruido } from '../src/contabilidad/types/asiento.types';
import { asientoCompra } from '../src/contabilidad/utils/constructores-asiento';
import { crearApp } from './utils/crear-app';
import { errorApi } from './utils/error-api';
import { limpiarBase } from './utils/limpiar-base';
import {
  lineasDto,
  ModuloAsientoPrueba,
} from './utils/controlador-asiento-prueba';
import {
  filaCompra,
  insertar,
  NegocioNucleo,
  prepararNegocioNucleo,
} from './utils/nucleo-de-prueba';
import {
  crearNegocioDePrueba,
  crearUsuarioDePrueba,
} from './utils/usuarios-de-prueba';

const HOY = '2026-12-20';
const INICIO = '2026-11-01';
const d = (v: Decimal.Value) => new Decimal(v);

/** Compra General de 100 con factura: Inventario 87 [p] y crédito fiscal 13 contra Caja 100. */
const compra87_13 = (n: NegocioNucleo): AsientoConstruido =>
  asientoCompra({
    numero: 1,
    medioPago: 'EFECTIVO',
    totalIva: d(13),
    totalNeto: d(87),
    lineas: [{ idProducto: n.idProducto, neto: d(87) }],
  });

const filaCompraGeneral = (n: NegocioNucleo, fecha: string) =>
  filaCompra(n, {
    fecha,
    con_factura: true,
    total_bruto: 100,
    total_iva: 13,
    total_neto: 87,
  });

/** `AsientoService` (D6, `architecture.md` §8): registrar, revertir y delDocumento. */
describe('Asientos (e2e)', () => {
  let app: NestExpressApplication;
  let ds: DataSource;
  let a: NegocioNucleo;
  let b: NegocioNucleo;
  let tokenA: string;

  const http = () => request(app.getHttpServer());
  const post = (ruta: string, cuerpo: object) =>
    http()
      .post(`/api/prueba-asiento/${ruta}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send(cuerpo);
  const ERROR_500 = errorApi({
    statusCode: 500,
    message: MENSAJE_ERROR_INTERNO,
    error: 'Internal Server Error',
  });

  /** Lo que una operación fallida no debe dejar en el negocio A. */
  const estadoA = async () =>
    (
      await ds.query<Record<string, string>[]>(
        `SELECT (SELECT count(*) FROM compra WHERE id_negocio = $1) AS compras,
                (SELECT count(*) FROM asiento WHERE id_negocio = $1) AS asientos,
                (SELECT count(*) FROM asiento_detalle WHERE id_negocio = $1) AS lineas,
                (SELECT ultimo_numero FROM correlativo
                  WHERE id_negocio = $1 AND tipo_documento = 'ASIENTO') AS correlativo`,
        [a.idNegocio],
      )
    )[0];

  /** Llama al servicio con la sesión de un negocio, en su propia transacción. */
  const comoNegocio = <T>(
    n: NegocioNucleo,
    fn: (manager: EntityManager) => Promise<T>,
  ): Promise<T> =>
    app
      .get(RequestContextService)
      .ejecutarConContexto(
        { idUsuario: n.idUsuario, idNegocio: n.idNegocio },
        () => ds.transaction(fn),
      );

  /** Registra por HTTP la compra General de A en `fecha` y devuelve los ids. */
  const registrarCompraA = async (fecha: string) => {
    const res = await post('registrar', {
      compra: filaCompraGeneral(a, fecha),
      fecha,
      glosa: 'Compra N° 1',
      lineas: lineasDto(compra87_13(a)),
    }).expect(201);
    return res.body as {
      idCompra: number;
      asiento: { idAsiento: number; numero: number };
    };
  };

  beforeAll(async () => {
    app = await crearApp([ModuloAsientoPrueba], {
      reloj: new RelojFijo(HOY),
    });
    ds = app.get(DataSource);
    await limpiarBase(ds);
    const negocioA = await crearNegocioDePrueba(ds, 'Tienda A', {
      fechaInicio: INICIO,
    });
    const negocioB = await crearNegocioDePrueba(ds, 'Tienda B', {
      fechaInicio: INICIO,
    });
    const duenoA = await crearUsuarioDePrueba(ds, { negocio: negocioA });
    const duenoB = await crearUsuarioDePrueba(ds, { negocio: negocioB });
    a = await prepararNegocioNucleo(ds, negocioA, duenoA.idUsuario);
    b = await prepararNegocioNucleo(ds, negocioB, duenoB.idUsuario);
    tokenA = (
      await http()
        .post('/api/auth/login')
        .send({ usuario: duenoA.usuario, clave: duenoA.clave })
        .expect(200)
    ).body.token as string;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('registrar', () => {
    it('compra General 87/13: correlativo, negocio, usuario, auxiliar y cuadre en la base', async () => {
      const { idCompra, asiento } = await registrarCompraA('2026-12-01');
      const [fila] = await ds.query<Record<string, unknown>[]>(
        `SELECT a.numero, a.id_negocio, a.usuario_registro, a.tipo, a.id_compra, a.glosa,
                c.ultimo_numero
           FROM asiento a
           JOIN correlativo c ON c.id_negocio = a.id_negocio AND c.tipo_documento = 'ASIENTO'
          WHERE a.id_asiento = $1`,
        [asiento.idAsiento],
      );
      expect(fila).toEqual({
        numero: asiento.numero,
        id_negocio: a.idNegocio,
        usuario_registro: a.idUsuario,
        tipo: 'AUTOMATICO',
        id_compra: idCompra,
        glosa: 'Compra N° 1',
        ultimo_numero: asiento.numero,
      });
      const lineas = await ds.query<Record<string, unknown>[]>(
        `SELECT c.codigo_sistema, l.usa_auxiliar_producto, l.id_producto, l.debe, l.haber,
                l.id_negocio, l.usuario_registro
           FROM asiento_detalle l JOIN cuenta c ON c.id_cuenta = l.id_cuenta
          WHERE l.id_asiento = $1 ORDER BY l.id_asiento_detalle`,
        [asiento.idAsiento],
      );
      const comun = { id_negocio: a.idNegocio, usuario_registro: a.idUsuario };
      expect(lineas).toEqual([
        {
          codigo_sistema: 'INVENTARIO',
          usa_auxiliar_producto: true,
          id_producto: a.idProducto,
          debe: '87.00',
          haber: '0.00',
          ...comun,
        },
        {
          codigo_sistema: 'CREDITO_FISCAL_IVA',
          usa_auxiliar_producto: false,
          id_producto: null,
          debe: '13.00',
          haber: '0.00',
          ...comun,
        },
        {
          codigo_sistema: 'CAJA',
          usa_auxiliar_producto: false,
          id_producto: null,
          debe: '0.00',
          haber: '100.00',
          ...comun,
        },
      ]);
    });

    it('valor cero (decisión 191): no inserta asiento y responde null', async () => {
      const antes = await estadoA();
      const res = await post('registrar', {
        compra: filaCompra(a, { total_bruto: 0, total_neto: 0 }),
        fecha: '2026-12-01',
        glosa: 'Compra bonificada',
        lineas: [],
      }).expect(201);
      expect(res.body.asiento).toBeNull();
      const despues = await estadoA();
      expect(despues.asientos).toBe(antes.asientos);
      expect(despues.correlativo).toBe(antes.correlativo);
    });

    it('descuadrado por 0,01 → 500 y no queda nada (ni la compra)', async () => {
      const antes = await estadoA();
      const lineas = lineasDto(compra87_13(a));
      lineas[2].haber = '99.99';
      const res = await post('registrar', {
        compra: filaCompraGeneral(a, '2026-12-01'),
        fecha: '2026-12-01',
        glosa: 'Descuadrado',
        lineas,
      }).expect(500);
      expect(res.body).toEqual(ERROR_500);
      expect(await estadoA()).toEqual(antes);
    });

    it.each([
      [
        'una línea de Inventario sin producto',
        () => [
          { codigoSistema: 'INVENTARIO', debe: '100.00', haber: '0.00' },
          { codigoSistema: 'CAJA', debe: '0.00', haber: '100.00' },
        ],
      ],
      [
        'la cuenta agrupadora de gastos',
        () => [
          { codigoSistema: 'GASTOS_OPERACION', debe: '100.00', haber: '0.00' },
          { codigoSistema: 'CAJA', debe: '0.00', haber: '100.00' },
        ],
      ],
      [
        'una cuenta de B por id',
        () => [
          { idCuenta: b.cuentas.CAJA.idCuenta, debe: '100.00', haber: '0.00' },
          { codigoSistema: 'BANCOS', debe: '0.00', haber: '100.00' },
        ],
      ],
    ])('%s → 500 sin dejar nada', async (_caso, lineas) => {
      const antes = await estadoA();
      const res = await post('registrar', {
        compra: filaCompraGeneral(a, '2026-12-01'),
        fecha: '2026-12-01',
        glosa: 'Mal armado',
        lineas: lineas(),
      }).expect(500);
      expect(res.body).toEqual(ERROR_500);
      expect(await estadoA()).toEqual(antes);
    });

    it('una fecha futura → 400 (asegurarAbierto) y la compra no queda', async () => {
      const antes = await estadoA();
      await post('registrar', {
        compra: filaCompraGeneral(a, '2026-12-01'),
        fecha: '2026-12-21',
        glosa: 'Futura',
        lineas: lineasDto(compra87_13(a)),
      }).expect(400);
      expect(await estadoA()).toEqual(antes);
    });

    it('el trigger rechaza UPDATE y DELETE de un asiento registrado por el servicio (23001)', async () => {
      const { asiento } = await registrarCompraA('2026-12-02');
      for (const sql of [
        `UPDATE asiento SET glosa = 'Cambiada' WHERE id_asiento = $1`,
        'DELETE FROM asiento WHERE id_asiento = $1',
        `UPDATE asiento_detalle SET debe = debe WHERE id_asiento = $1`,
        'DELETE FROM asiento_detalle WHERE id_asiento = $1',
      ]) {
        await expect(ds.query(sql, [asiento.idAsiento])).rejects.toMatchObject({
          code: '23001',
        });
      }
    });
  });

  describe('revertir y delDocumento', () => {
    let original: {
      idCompra: number;
      asiento: { idAsiento: number; numero: number };
    };
    let idReversion: number;

    beforeAll(async () => {
      original = await registrarCompraA('2026-11-10');
    });

    it.each([
      ['anterior al original', '2026-11-09', 'anterior a la del asiento'],
      ['de otro mes', '2026-12-01', 'mismo mes que el asiento'],
    ])('una fecha %s → 400 sin dejar nada', async (_caso, fecha, mensaje) => {
      const antes = await estadoA();
      const res = await post('revertir', {
        idAsiento: original.asiento.idAsiento,
        fecha,
      }).expect(400);
      expect(res.body.message).toContain(mensaje);
      expect(await estadoA()).toEqual(antes);
    });

    it('el inverso exacto, con el mismo documento y otro número', async () => {
      const res = await post('revertir', {
        idAsiento: original.asiento.idAsiento,
        fecha: '2026-11-12',
      }).expect(201);
      idReversion = res.body.idAsiento as number;
      expect(res.body).toMatchObject({
        tipo: 'REVERSION',
        fecha: '2026-11-12',
        idCompra: original.idCompra,
        idAsientoRevertido: original.asiento.idAsiento,
        glosa: `Reversión del asiento N° ${original.asiento.numero} · Compra N° 1`,
      });
      expect(res.body.numero).not.toBe(original.asiento.numero);

      const lineas = (id: number) =>
        ds.query<Record<string, unknown>[]>(
          `SELECT id_cuenta, usa_auxiliar_producto, id_producto, debe, haber
             FROM asiento_detalle WHERE id_asiento = $1 ORDER BY id_asiento_detalle`,
          [id],
        );
      const inversas = (await lineas(original.asiento.idAsiento)).map((l) => ({
        ...l,
        debe: l.haber,
        haber: l.debe,
      }));
      expect(await lineas(idReversion)).toEqual(inversas);
    });

    it('una segunda reversión → 409, y revertir la reversión → 409', async () => {
      const antes = await estadoA();
      const segunda = await post('revertir', {
        idAsiento: original.asiento.idAsiento,
        fecha: '2026-11-13',
      }).expect(409);
      expect(segunda.body.message).toContain('ya fue revertido');
      const deLaReversion = await post('revertir', {
        idAsiento: idReversion,
        fecha: '2026-11-13',
      }).expect(409);
      expect(deLaReversion.body.message).toContain('es una reversión');
      expect(await estadoA()).toEqual(antes);
    });

    it('delDocumento devuelve el automático, nunca la reversión', async () => {
      const res = await post('del-documento', {
        tipo: 'COMPRA',
        id: original.idCompra,
      }).expect(201);
      expect(res.body.asiento).toMatchObject({
        idAsiento: original.asiento.idAsiento,
        tipo: 'AUTOMATICO',
      });
    });

    it('dos reversiones a la vez: la segunda espera el FOR UPDATE y responde 409', async () => {
      const { asiento } = await registrarCompraA('2026-12-03');
      const servicio = app.get(AsientoService);
      const contexto = app.get(RequestContextService);
      const sesion = { idUsuario: a.idUsuario, idNegocio: a.idNegocio };
      const primera = ds.createQueryRunner();
      const segunda = ds.createQueryRunner();
      await primera.connect();
      await segunda.connect();
      await primera.startTransaction();
      await segunda.startTransaction();
      try {
        await contexto.ejecutarConContexto(sesion, () =>
          servicio.revertir(primera.manager, {
            idAsiento: asiento.idAsiento,
            fecha: '2026-12-05',
          }),
        );
        const resultado = contexto
          .ejecutarConContexto(sesion, () =>
            servicio.revertir(segunda.manager, {
              idAsiento: asiento.idAsiento,
              fecha: '2026-12-05',
            }),
          )
          .then(
            () => null,
            (error: unknown) => error,
          );
        const esperando = async (): Promise<boolean> => {
          for (let i = 0; i < 30; i++) {
            const [{ n }] = await ds.query<{ n: string }[]>(
              `SELECT count(*) AS n FROM pg_stat_activity
                WHERE datname = current_database() AND wait_event_type = 'Lock'`,
            );
            if (Number(n) > 0) return true;
            await new Promise((listo) => setTimeout(listo, 100));
          }
          return false;
        };
        expect(await esperando()).toBe(true);
        await primera.commitTransaction();
        const error = await resultado;
        expect(error).toBeInstanceOf(ConflictException);
        expect((error as Error).message).toContain('ya fue revertido');
      } finally {
        for (const runner of [primera, segunda]) {
          if (runner.isTransactionActive) await runner.rollbackTransaction();
          await runner.release();
        }
      }
      const [{ n }] = await ds.query<{ n: string }[]>(
        'SELECT count(*) AS n FROM asiento WHERE id_asiento_revertido = $1',
        [asiento.idAsiento],
      );
      expect(Number(n)).toBe(1);
    });
  });

  describe('aislamiento A/B', () => {
    let compraB: number;
    let asientoB: number;

    beforeAll(async () => {
      const registrado = await comoNegocio(b, async (manager) => {
        const idCompra = await insertar(
          manager,
          'compra',
          filaCompraGeneral(b, '2026-12-01'),
        );
        const asiento = await app.get(AsientoService).registrar(manager, {
          origen: { tipo: 'COMPRA', id: idCompra },
          fecha: '2026-12-01',
          construido: compra87_13(b),
        });
        return { idCompra, idAsiento: asiento!.idAsiento };
      });
      compraB = registrado.idCompra;
      asientoB = registrado.idAsiento;
    });

    it('A no revierte un asiento de B (404)', async () => {
      await post('revertir', {
        idAsiento: asientoB,
        fecha: '2026-12-05',
      }).expect(404);
    });

    it('A no obtiene el asiento de una compra de B', async () => {
      const res = await post('del-documento', {
        tipo: 'COMPRA',
        id: compraB,
      }).expect(201);
      expect(res.body.asiento).toBeNull();
    });

    it('A no registra un asiento con la compra de B (23503 → 409) y no consume su correlativo', async () => {
      const antes = await estadoA();
      await post('registrar', {
        idCompra: compraB,
        fecha: '2026-12-01',
        glosa: 'Compra de otro negocio',
        lineas: lineasDto(compra87_13(a)),
      }).expect(409);
      expect(await estadoA()).toEqual(antes);
    });
  });

  // Al final: cierra noviembre de A.
  describe('mes cerrado', () => {
    it('revertir en un mes cerrado → 400 sin dejar nada', async () => {
      const { asiento } = await registrarCompraA('2026-11-20');
      await ds.query(
        `UPDATE periodo SET estado = 'CERRADO', fecha_cierre = now()
          WHERE id_negocio = $1 AND anio = 2026 AND mes = 11`,
        [a.idNegocio],
      );
      const antes = await estadoA();
      const res = await post('revertir', {
        idAsiento: asiento.idAsiento,
        fecha: '2026-11-21',
      }).expect(400);
      expect(res.body.message).toContain('está cerrado');
      expect(await estadoA()).toEqual(antes);
    });
  });
});

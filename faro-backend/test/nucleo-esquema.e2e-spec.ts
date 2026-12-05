import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { redondearCosto } from '../src/common/utils/math.utils';
import { crearApp } from './utils/crear-app';
import { limpiarBase } from './utils/limpiar-base';
import { ModuloNucleoPrueba } from './utils/controlador-nucleo-prueba';
import {
  asientoCuadrado,
  Fila,
  filaAjuste,
  filaAjusteDetalle,
  filaAsiento,
  filaCompra,
  filaCompraDetalle,
  filaExistencia,
  filaGasto,
  filaKardex,
  filaLinea,
  filaLote,
  filaVenta,
  filaVentaDetalle,
  insertar,
  NegocioNucleo,
  prepararNegocioNucleo,
  siguienteNumero,
} from './utils/nucleo-de-prueba';
import {
  crearNegocioDePrueba,
  crearUsuarioDePrueba,
  UsuarioDePrueba,
} from './utils/usuarios-de-prueba';

/** Tablas que crea D5 (para revisar sus FK en el catálogo de PostgreSQL). */
const TABLAS_NUCLEO = [
  'existencia',
  'lote',
  'kardex_movimiento',
  'ajuste_inventario',
  'ajuste_inventario_detalle',
  'compra',
  'compra_detalle',
  'venta',
  'venta_detalle',
  'gasto',
  'asiento',
  'asiento_detalle',
];

/** Esquema del núcleo (D5, `architecture.md` §7, decisiones 165 a 180). Sin servicios: SQL directo. */
describe('Esquema del núcleo (e2e)', () => {
  let app: NestExpressApplication;
  let ds: DataSource;
  let a: NegocioNucleo;
  let b: NegocioNucleo;
  let tokenA: string;
  let duenoA: UsuarioDePrueba;

  // Filas base de A, válidas, que usan los casos.
  let idCompra: number;
  let idCompraDetalle: number;
  let idVenta: number;
  let idVentaDetalle: number;
  let idAjuste: number;
  let idAjusteDetalle: number;
  let idGasto: number;
  let idLote: number;
  let idKardex: number;
  let asiento: { idAsiento: number; lineas: number[] };

  const http = () => request(app.getHttpServer());
  /** El error de PostgreSQL de una promesa rechazada (código y restricción). */
  const falla = async (
    promesa: Promise<unknown>,
  ): Promise<{ code: string; constraint?: string }> => {
    try {
      await promesa;
    } catch (error) {
      return error as { code: string; constraint?: string };
    }
    throw new Error('Se esperaba un error de la base y no lo hubo.');
  };
  const contar = async (tabla: string): Promise<number> =>
    Number(
      (
        await ds.query<{ n: string }[]>(`SELECT count(*) AS n FROM "${tabla}"`)
      )[0].n,
    );

  beforeAll(async () => {
    app = await crearApp([ModuloNucleoPrueba]);
    ds = app.get(DataSource);
    await limpiarBase(ds);
    const negocioA = await crearNegocioDePrueba(ds, 'Tienda A');
    const negocioB = await crearNegocioDePrueba(ds, 'Tienda B');
    duenoA = await crearUsuarioDePrueba(ds, { negocio: negocioA });
    const duenoB = await crearUsuarioDePrueba(ds, { negocio: negocioB });
    a = await prepararNegocioNucleo(ds, negocioA, duenoA.idUsuario);
    b = await prepararNegocioNucleo(ds, negocioB, duenoB.idUsuario);
    tokenA = (
      await http()
        .post('/api/auth/login')
        .send({ usuario: duenoA.usuario, clave: duenoA.clave })
        .expect(200)
    ).body.token as string;

    idCompra = await insertar(ds, 'compra', filaCompra(a));
    idCompraDetalle = await insertar(
      ds,
      'compra_detalle',
      filaCompraDetalle(a, idCompra),
    );
    idVenta = await insertar(ds, 'venta', filaVenta(a));
    idVentaDetalle = await insertar(
      ds,
      'venta_detalle',
      filaVentaDetalle(a, idVenta),
    );
    idAjuste = await insertar(ds, 'ajuste_inventario', filaAjuste(a));
    idAjusteDetalle = await insertar(
      ds,
      'ajuste_inventario_detalle',
      filaAjusteDetalle(a, idAjuste),
    );
    idGasto = await insertar(ds, 'gasto', filaGasto(a));
    idLote = await insertar(ds, 'lote', filaLote(a, idCompraDetalle));
    idKardex = await insertar(
      ds,
      'kardex_movimiento',
      filaKardex(a, idCompraDetalle, { id_lote: idLote }),
    );
    asiento = await asientoCuadrado(ds, a, { id_compra: idCompra });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('CHECKs (23514, uno por caso)', () => {
    const casos: [string, string[], () => [string, Fila]][] = [
      [
        'existencia: cantidad negativa',
        ['ck_existencia_cantidad'],
        () => ['existencia', filaExistencia(a, { cantidad: -1 })],
      ],
      [
        'existencia: valor negativo',
        ['ck_existencia_valor', 'ck_existencia_promedio'],
        () => [
          'existencia',
          filaExistencia(a, { cantidad: 1, valor: -1, costo_promedio: 0 }),
        ],
      ],
      [
        'existencia: costo promedio negativo',
        ['ck_existencia_costo_promedio'],
        () => ['existencia', filaExistencia(a, { costo_promedio: -1 })],
      ],
      [
        'existencia: sin stock con valor',
        ['ck_existencia_cero'],
        () => ['existencia', filaExistencia(a, { cantidad: 0, valor: 5 })],
      ],
      [
        'existencia: promedio que no es valor / cantidad',
        ['ck_existencia_promedio'],
        () => [
          'existencia',
          filaExistencia(a, { cantidad: 3, valor: 10, costo_promedio: 3.3334 }),
        ],
      ],
      [
        'ajuste: tipo desconocido',
        ['ck_ajuste_inventario_tipo'],
        () => ['ajuste_inventario', filaAjuste(a, { tipo: 'ROBO' })],
      ],
      [
        'ajuste detalle: signo 2',
        ['ck_ajuste_inventario_detalle_signo'],
        () => [
          'ajuste_inventario_detalle',
          filaAjusteDetalle(a, idAjuste, {
            id_producto: a.idProducto2,
            signo: 2,
          }),
        ],
      ],
      [
        'ajuste detalle: cantidad 0',
        ['ck_ajuste_inventario_detalle_cantidad'],
        () => [
          'ajuste_inventario_detalle',
          filaAjusteDetalle(a, idAjuste, {
            id_producto: a.idProducto2,
            cantidad: 0,
          }),
        ],
      ],
      [
        'ajuste detalle: costo negativo',
        ['ck_ajuste_inventario_detalle_costo'],
        () => [
          'ajuste_inventario_detalle',
          filaAjusteDetalle(a, idAjuste, {
            id_producto: a.idProducto2,
            costo_unitario: -1,
          }),
        ],
      ],
      [
        'ajuste detalle: valor negativo',
        ['ck_ajuste_inventario_detalle_valor'],
        () => [
          'ajuste_inventario_detalle',
          filaAjusteDetalle(a, idAjuste, {
            id_producto: a.idProducto2,
            valor: -1,
          }),
        ],
      ],
      [
        'compra: número de factura sin factura',
        ['ck_compra_factura'],
        () => ['compra', filaCompra(a, { numero_factura: '123' })],
      ],
      [
        'compra: medio de pago QR (es BANCO)',
        ['ck_compra_medio_pago'],
        () => ['compra', filaCompra(a, { medio_pago: 'QR' })],
      ],
      [
        'compra: totales negativos',
        ['ck_compra_totales'],
        () => ['compra', filaCompra(a, { total_bruto: -1, total_neto: -1 })],
      ],
      [
        'compra: descuento distinto de 0',
        ['ck_compra_descuento'],
        () => ['compra', filaCompra(a, { total_descuento: 1, total_neto: 99 })],
      ],
      [
        'compra: neto que no es bruto − descuento − IVA',
        ['ck_compra_neto'],
        () => ['compra', filaCompra(a, { total_iva: 13 })],
      ],
      [
        'compra detalle: cantidad 0',
        ['ck_compra_detalle_cantidad'],
        () => [
          'compra_detalle',
          filaCompraDetalle(a, idCompra, {
            id_producto: a.idProducto2,
            cantidad: 0,
          }),
        ],
      ],
      [
        'compra detalle: precio negativo',
        ['ck_compra_detalle_montos'],
        () => [
          'compra_detalle',
          filaCompraDetalle(a, idCompra, {
            id_producto: a.idProducto2,
            precio_unitario: -1,
          }),
        ],
      ],
      [
        'compra detalle: descuento',
        ['ck_compra_detalle_descuento'],
        () => [
          'compra_detalle',
          filaCompraDetalle(a, idCompra, {
            id_producto: a.idProducto2,
            descuento: 1,
            neto: 99,
          }),
        ],
      ],
      [
        'compra detalle: neto',
        ['ck_compra_detalle_neto'],
        () => [
          'compra_detalle',
          filaCompraDetalle(a, idCompra, {
            id_producto: a.idProducto2,
            iva: 13,
          }),
        ],
      ],
      [
        'venta: tipo desconocido',
        ['ck_venta_tipo'],
        () => ['venta', filaVenta(a, { tipo: 'WEB' })],
      ],
      [
        'venta: medio de pago',
        ['ck_venta_medio_pago'],
        () => ['venta', filaVenta(a, { medio_pago: 'TARJETA' })],
      ],
      [
        'venta: costo negativo',
        ['ck_venta_totales'],
        () => ['venta', filaVenta(a, { total_costo: -1 })],
      ],
      [
        'venta: descuento',
        ['ck_venta_descuento'],
        () => ['venta', filaVenta(a, { total_descuento: 1, total_neto: 99 })],
      ],
      [
        'venta: neto que no descuenta IVA e IT',
        ['ck_venta_neto'],
        () => ['venta', filaVenta(a, { total_iva: 13, total_it: 3 })],
      ],
      [
        'venta detalle: cantidad 0',
        ['ck_venta_detalle_cantidad'],
        () => [
          'venta_detalle',
          filaVentaDetalle(a, idVenta, {
            id_producto: a.idProducto2,
            cantidad: 0,
          }),
        ],
      ],
      [
        'venta detalle: costo negativo',
        ['ck_venta_detalle_montos'],
        () => [
          'venta_detalle',
          filaVentaDetalle(a, idVenta, {
            id_producto: a.idProducto2,
            costo: -1,
          }),
        ],
      ],
      [
        'venta detalle: descuento',
        ['ck_venta_detalle_descuento'],
        () => [
          'venta_detalle',
          filaVentaDetalle(a, idVenta, {
            id_producto: a.idProducto2,
            descuento: 1,
            neto: 99,
          }),
        ],
      ],
      [
        'venta detalle: neto',
        ['ck_venta_detalle_neto'],
        () => [
          'venta_detalle',
          filaVentaDetalle(a, idVenta, { id_producto: a.idProducto2, it: 3 }),
        ],
      ],
      [
        'gasto: número de factura sin factura',
        ['ck_gasto_factura'],
        () => ['gasto', filaGasto(a, { numero_factura: '9' })],
      ],
      [
        'gasto: medio de pago',
        ['ck_gasto_medio_pago'],
        () => ['gasto', filaGasto(a, { medio_pago: 'QR' })],
      ],
      [
        'gasto: bruto 0',
        ['ck_gasto_montos'],
        () => ['gasto', filaGasto(a, { bruto: 0, neto: 0 })],
      ],
      [
        'gasto: neto que no es bruto − IVA',
        ['ck_gasto_neto'],
        () => ['gasto', filaGasto(a, { iva: 13 })],
      ],
      [
        'lote: sin origen',
        ['ck_lote_origen'],
        () => [
          'lote',
          filaLote(a, idCompraDetalle, { id_compra_detalle: null }),
        ],
      ],
      [
        'lote: dos orígenes',
        ['ck_lote_origen'],
        () => [
          'lote',
          filaLote(a, idCompraDetalle, {
            id_ajuste_inventario_detalle: idAjusteDetalle,
          }),
        ],
      ],
      [
        'lote: cantidad inicial 0',
        ['ck_lote_cantidad_inicial', 'ck_lote_cantidad_saldo'],
        () => [
          'lote',
          filaLote(a, idCompraDetalle, {
            cantidad_inicial: 0,
            cantidad_saldo: 0,
            valor_saldo: 0,
          }),
        ],
      ],
      [
        'lote: costo negativo',
        ['ck_lote_costo_unitario'],
        () => ['lote', filaLote(a, idCompraDetalle, { costo_unitario: -1 })],
      ],
      [
        'lote: saldo mayor que lo que entró',
        ['ck_lote_cantidad_saldo'],
        () => ['lote', filaLote(a, idCompraDetalle, { cantidad_saldo: 11 })],
      ],
      [
        'lote: valor de saldo mayor que el inicial',
        ['ck_lote_valor_saldo'],
        () => ['lote', filaLote(a, idCompraDetalle, { valor_saldo: 101 })],
      ],
      [
        'lote: sin saldo con valor',
        ['ck_lote_cero'],
        () => [
          'lote',
          filaLote(a, idCompraDetalle, { cantidad_saldo: 0, valor_saldo: 1 }),
        ],
      ],
      [
        'kardex: tipo desconocido',
        ['ck_kardex_tipo'],
        () => [
          'kardex_movimiento',
          filaKardex(a, idCompraDetalle, { tipo: 'AJUSTE' }),
        ],
      ],
      [
        'kardex: sin origen',
        ['ck_kardex_origen'],
        () => [
          'kardex_movimiento',
          filaKardex(a, idCompraDetalle, { id_compra_detalle: null }),
        ],
      ],
      [
        'kardex: dos orígenes',
        ['ck_kardex_origen'],
        () => [
          'kardex_movimiento',
          filaKardex(a, idCompraDetalle, { id_venta_detalle: idVentaDetalle }),
        ],
      ],
      [
        'kardex: cantidad 0',
        ['ck_kardex_montos'],
        () => [
          'kardex_movimiento',
          filaKardex(a, idCompraDetalle, { cantidad: 0 }),
        ],
      ],
      [
        'kardex: sin saldo con valor',
        ['ck_kardex_saldo_cero'],
        () => [
          'kardex_movimiento',
          filaKardex(a, idCompraDetalle, { saldo_cantidad: 0, saldo_valor: 5 }),
        ],
      ],
      [
        'asiento: número 0',
        ['ck_asiento_numero'],
        () => ['asiento', filaAsiento(a, { numero: 0, id_gasto: idGasto })],
      ],
      [
        'asiento: tipo desconocido',
        ['ck_asiento_tipo'],
        () => [
          'asiento',
          filaAsiento(a, { tipo: 'APERTURA', id_gasto: idGasto }),
        ],
      ],
      [
        'asiento: automático sin documento',
        ['ck_asiento_documento'],
        () => ['asiento', filaAsiento(a)],
      ],
      [
        'asiento: automático con dos documentos',
        ['ck_asiento_documento'],
        () => [
          'asiento',
          filaAsiento(a, { id_gasto: idGasto, id_venta: idVenta }),
        ],
      ],
      [
        'asiento: manual con documento',
        ['ck_asiento_documento'],
        () => [
          'asiento',
          filaAsiento(a, { tipo: 'MANUAL', id_gasto: idGasto }),
        ],
      ],
      [
        'asiento: reversión sin el revertido',
        ['ck_asiento_reversion'],
        () => [
          'asiento',
          filaAsiento(a, { tipo: 'REVERSION', id_gasto: idGasto }),
        ],
      ],
      [
        'asiento: automático que dice revertir',
        ['ck_asiento_reversion'],
        () => [
          'asiento',
          filaAsiento(a, {
            id_gasto: idGasto,
            id_asiento_revertido: asiento.idAsiento,
          }),
        ],
      ],
      [
        'línea: debe y haber a la vez',
        ['ck_asiento_detalle_monto'],
        () => [
          'asiento_detalle',
          filaLinea(a, asiento.idAsiento, 'CAJA', { debe: 1, haber: 1 }),
        ],
      ],
      [
        'línea: en cero',
        ['ck_asiento_detalle_monto'],
        () => ['asiento_detalle', filaLinea(a, asiento.idAsiento, 'CAJA', {})],
      ],
      [
        'línea: monto negativo',
        ['ck_asiento_detalle_monto'],
        () => [
          'asiento_detalle',
          filaLinea(a, asiento.idAsiento, 'CAJA', { debe: -5 }),
        ],
      ],
      [
        'línea: Caja con producto (spec §5.8)',
        ['ck_asiento_detalle_auxiliar'],
        () => [
          'asiento_detalle',
          filaLinea(
            a,
            asiento.idAsiento,
            'CAJA',
            { debe: 1 },
            { id_producto: a.idProducto },
          ),
        ],
      ],
      [
        'línea: Inventario sin producto',
        ['ck_asiento_detalle_auxiliar'],
        () => [
          'asiento_detalle',
          filaLinea(
            a,
            asiento.idAsiento,
            'INVENTARIO',
            { debe: 1 },
            { id_producto: null },
          ),
        ],
      ],
    ];

    it.each(casos)('%s', async (_nombre, restricciones, armar) => {
      const [tabla, fila] = armar();
      const error = await falla(insertar(ds, tabla, fila));
      expect(error.code).toBe('23514');
      expect(restricciones).toContain(error.constraint);
    });
  });

  describe('ck_existencia_promedio con un empate (decisión 179)', () => {
    it('valor 1,00 y cantidad 32 admiten 0,0313 (redondeo hacia arriba) y rechazan 0,0312', async () => {
      expect(redondearCosto('0.03125').toFixed(4)).toBe('0.0313');
      await insertar(
        ds,
        'existencia',
        filaExistencia(a, { cantidad: 32, valor: 1, costo_promedio: 0.0313 }),
      );
      const error = await falla(
        insertar(
          ds,
          'existencia',
          filaExistencia(a, {
            id_producto: a.idProducto2,
            cantidad: 32,
            valor: 1,
            costo_promedio: 0.0312,
          }),
        ),
      );
      expect(error).toMatchObject({
        code: '23514',
        constraint: 'ck_existencia_promedio',
      });
    });
  });

  describe('FK compuestas con id_negocio (decisión 169)', () => {
    it('toda FK del núcleo hacia una tabla de negocio incluye id_negocio', async () => {
      const fks = await ds.query<
        { nombre: string; destino: string; con_negocio: boolean }[]
      >(
        `SELECT c.conname AS nombre, c.confrelid::regclass::text AS destino,
                EXISTS (SELECT 1 FROM unnest(c.conkey) k
                          JOIN pg_attribute t ON t.attrelid = c.conrelid AND t.attnum = k
                         WHERE t.attname = 'id_negocio') AS con_negocio
           FROM pg_constraint c
          WHERE c.contype = 'f' AND c.conrelid::regclass::text = ANY($1)`,
        [TABLAS_NUCLEO],
      );
      const deNegocio = fks.filter(
        (f) => !['negocio', 'regimen_tributario'].includes(f.destino),
      );
      expect(deNegocio.length).toBeGreaterThanOrEqual(35);
      expect(deNegocio.filter((f) => !f.con_negocio)).toEqual([]);
    });

    const casos: [string, () => [string, Fila]][] = [
      [
        'un detalle de compra con un producto de B',
        () => [
          'compra_detalle',
          filaCompraDetalle(a, idCompra, { id_producto: b.idProducto }),
        ],
      ],
      [
        'una compra con un proveedor de B',
        () => ['compra', filaCompra(a, { id_proveedor: b.idProveedor })],
      ],
      [
        'una venta con un usuario de B',
        () => ['venta', filaVenta(a, { id_usuario: b.idUsuario })],
      ],
      [
        'una venta en una sucursal de B',
        () => ['venta', filaVenta(a, { id_sucursal: b.idSucursal })],
      ],
      [
        'un gasto con una categoría de B',
        () => [
          'gasto',
          filaGasto(a, { id_categoria_gasto: b.idCategoriaGasto }),
        ],
      ],
      [
        'una existencia con un producto de B',
        () => ['existencia', filaExistencia(a, { id_producto: b.idProducto })],
      ],
      [
        'el kardex con el lote de otro producto del mismo negocio',
        () => [
          'kardex_movimiento',
          filaKardex(a, idCompraDetalle, {
            id_producto: a.idProducto2,
            id_lote: idLote,
          }),
        ],
      ],
      [
        'un asiento de B con una venta de A (por id)',
        () => ['asiento', filaAsiento(b, { id_venta: idVenta })],
      ],
      [
        'una línea con una cuenta de B',
        () => [
          'asiento_detalle',
          filaLinea(
            a,
            asiento.idAsiento,
            'CAJA',
            { debe: 1 },
            { id_cuenta: b.cuentas.CAJA.idCuenta },
          ),
        ],
      ],
      [
        'una línea que copia mal usa_auxiliar_producto',
        () => [
          'asiento_detalle',
          filaLinea(
            a,
            asiento.idAsiento,
            'CAJA',
            { debe: 1 },
            { usa_auxiliar_producto: true, id_producto: a.idProducto },
          ),
        ],
      ],
    ];

    it.each(casos)('rechaza %s (23503)', async (_nombre, armar) => {
      const [tabla, fila] = armar();
      const error = await falla(insertar(ds, tabla, fila));
      expect(error.code).toBe('23503');
    });

    it('el kardex de B con un lote de A falla por la FK aunque el origen sea válido', async () => {
      const idCompraB = await insertar(ds, 'compra', filaCompra(b));
      const idDetalleB = await insertar(
        ds,
        'compra_detalle',
        filaCompraDetalle(b, idCompraB),
      );
      const error = await falla(
        insertar(
          ds,
          'kardex_movimiento',
          filaKardex(b, idDetalleB, { id_lote: idLote }),
        ),
      );
      expect(error).toMatchObject({
        code: '23503',
        constraint: 'fk_kardex_movimiento_lote',
      });
    });
  });

  describe('solo inserción (fn_solo_insercion, 23001)', () => {
    const filas = (): [string, string, number][] => [
      ['compra_detalle', 'id_compra_detalle', idCompraDetalle],
      ['venta_detalle', 'id_venta_detalle', idVentaDetalle],
      [
        'ajuste_inventario_detalle',
        'id_ajuste_inventario_detalle',
        idAjusteDetalle,
      ],
      ['kardex_movimiento', 'id_kardex_movimiento', idKardex],
      ['asiento', 'id_asiento', asiento.idAsiento],
      ['asiento_detalle', 'id_asiento_detalle', asiento.lineas[0]],
    ];

    it('UPDATE y DELETE fallan en detalles, kardex y asientos', async () => {
      for (const [tabla, columna, id] of filas()) {
        const actualizar = await falla(
          ds.query(
            `UPDATE "${tabla}" SET usuario_registro = 99 WHERE "${columna}" = $1`,
            [id],
          ),
        );
        expect([tabla, actualizar.code]).toEqual([tabla, '23001']);
        const borrar = await falla(
          ds.query(`DELETE FROM "${tabla}" WHERE "${columna}" = $1`, [id]),
        );
        expect([tabla, borrar.code]).toEqual([tabla, '23001']);
      }
    });
  });

  describe('solo anulación de las cabeceras (fn_documento_solo_anulacion, decisión 174)', () => {
    const cabeceras = (): [string, string, number][] => [
      ['compra', 'id_compra', idCompra],
      ['venta', 'id_venta', idVenta],
      ['gasto', 'id_gasto', idGasto],
      ['ajuste_inventario', 'id_ajuste_inventario', idAjuste],
    ];

    it('sin anular, cambiar otra columna o borrar da 23001', async () => {
      for (const [tabla, columna, id] of cabeceras()) {
        const editar = await falla(
          ds.query(
            `UPDATE "${tabla}" SET fecha = '2026-12-02' WHERE "${columna}" = $1`,
            [id],
          ),
        );
        expect([tabla, editar.code]).toEqual([tabla, '23001']);
        const borrar = await falla(
          ds.query(`DELETE FROM "${tabla}" WHERE "${columna}" = $1`, [id]),
        );
        expect([tabla, borrar.code]).toEqual([tabla, '23001']);
      }
    });

    it('anular junto con otro cambio da 23001', async () => {
      const editar = await falla(
        ds.query(
          `UPDATE compra SET anulado = true, motivo_anulacion = 'x', observacion = 'cambiada' WHERE id_compra = $1`,
          [idCompra],
        ),
      );
      expect(editar.code).toBe('23001');
    });

    it('anularRegistro pasa en las cuatro, con usuario_anulacion del contexto (subscriber)', async () => {
      for (const [tabla, columna, id] of cabeceras()) {
        await http()
          .post('/api/prueba-nucleo/anular')
          .set({ Authorization: `Bearer ${tokenA}` })
          .send({ tabla, id })
          .expect(201);
        const [fila] = await ds.query<
          {
            anulado: boolean;
            usuario_anulacion: number;
            motivo_anulacion: string;
          }[]
        >(
          `SELECT anulado, usuario_anulacion, motivo_anulacion FROM "${tabla}" WHERE "${columna}" = $1`,
          [id],
        );
        expect([tabla, fila]).toEqual([
          tabla,
          {
            anulado: true,
            usuario_anulacion: duenoA.idUsuario,
            motivo_anulacion: 'Error de carga',
          },
        ]);
      }
    });

    it('un anulado no se desanula, no se vuelve a anular ni se edita (23001)', async () => {
      for (const sql of [
        'UPDATE compra SET anulado = false WHERE id_compra = $1',
        `UPDATE compra SET motivo_anulacion = 'otro' WHERE id_compra = $1`,
        `UPDATE compra SET observacion = 'x' WHERE id_compra = $1`,
      ]) {
        expect((await falla(ds.query(sql, [idCompra]))).code).toBe('23001');
      }
    });
  });

  describe('cuadre del asiento al COMMIT (fn_asiento_cuadrado, decisión 171)', () => {
    const enTransaccion = (
      lineas: [string, { debe?: number; haber?: number }][],
    ) =>
      ds.transaction(async (m) => {
        const idGastoNuevo = await insertar(m, 'gasto', filaGasto(a));
        const id = await insertar(
          m,
          'asiento',
          filaAsiento(a, { id_gasto: idGastoNuevo }),
        );
        for (const [cuenta, lado] of lineas) {
          await insertar(m, 'asiento_detalle', filaLinea(a, id, cuenta, lado));
        }
        return id;
      });

    it('un asiento cuadrado se confirma', async () => {
      const id = await enTransaccion([
        ['INVENTARIO', { debe: 10.5 }],
        ['CAJA', { haber: 10.5 }],
      ]);
      expect(id).toBeGreaterThan(0);
    });

    it.each([
      ['sin líneas', []],
      ['con una sola línea', [['CAJA', { debe: 10 }]]],
      [
        'descuadrado por 0,01',
        [
          ['INVENTARIO', { debe: 10 }],
          ['CAJA', { haber: 9.99 }],
        ],
      ],
    ] as [string, [string, { debe?: number; haber?: number }][]][])(
      '%s falla al COMMIT con P0001 y no deja nada',
      async (_nombre, lineas) => {
        const asientos = await contar('asiento');
        const gastos = await contar('gasto');
        const error = await falla(enTransaccion(lineas));
        expect(error.code).toBe('P0001');
        expect(await contar('asiento')).toBe(asientos);
        expect(await contar('gasto')).toBe(gastos);
      },
    );
  });

  describe('únicos', () => {
    it('número de documento por negocio; el mismo número en otro negocio sí', async () => {
      const numero = siguienteNumero();
      await insertar(ds, 'compra', filaCompra(a, { numero }));
      expect(
        (await falla(insertar(ds, 'compra', filaCompra(a, { numero })))).code,
      ).toBe('23505');
      await insertar(ds, 'compra', filaCompra(b, { numero }));
    });

    it('clave_envio una vez por negocio (decisión 119)', async () => {
      const clave = '6f1c2e0a-1d2b-4c3d-8e4f-5a6b7c8d9e0f';
      await insertar(ds, 'venta', filaVenta(a, { clave_envio: clave }));
      expect(
        (
          await falla(
            insertar(ds, 'venta', filaVenta(a, { clave_envio: clave })),
          )
        ).code,
      ).toBe('23505');
    });

    it('un solo asiento AUTOMATICO por documento (decisión 170)', async () => {
      const error = await falla(
        asientoCuadrado(ds, a, { id_compra: idCompra }),
      );
      expect(error).toMatchObject({
        code: '23505',
        constraint: 'uq_asiento_compra_automatico',
      });
    });

    it('un asiento se revierte una sola vez', async () => {
      await asientoCuadrado(ds, a, {
        tipo: 'REVERSION',
        id_compra: idCompra,
        id_asiento_revertido: asiento.idAsiento,
      });
      const error = await falla(
        asientoCuadrado(ds, a, {
          tipo: 'REVERSION',
          id_compra: idCompra,
          id_asiento_revertido: asiento.idAsiento,
        }),
      );
      expect(error).toMatchObject({
        code: '23505',
        constraint: 'uq_asiento_revertido',
      });
    });

    it('un movimiento de kardex se revierte una sola vez', async () => {
      const reversion = (extra: Fila = {}) =>
        filaKardex(a, idCompraDetalle, {
          tipo: 'SALIDA',
          id_lote: idLote,
          id_kardex_movimiento_revertido: idKardex,
          saldo_cantidad: 0,
          saldo_valor: 0,
          ...extra,
        });
      await insertar(ds, 'kardex_movimiento', reversion());
      expect(
        (await falla(insertar(ds, 'kardex_movimiento', reversion())))
          .constraint,
      ).toBe('uq_kardex_revertido');
    });

    it('un gasto se copia una vez; si la copia se anula, se puede volver a copiar', async () => {
      const origen = await insertar(
        ds,
        'gasto',
        filaGasto(a, { es_recurrente: true }),
      );
      const copia = await insertar(
        ds,
        'gasto',
        filaGasto(a, { id_gasto_origen: origen }),
      );
      expect(
        (
          await falla(
            insertar(ds, 'gasto', filaGasto(a, { id_gasto_origen: origen })),
          )
        ).constraint,
      ).toBe('uq_gasto_origen');
      await http()
        .post('/api/prueba-nucleo/anular')
        .set({ Authorization: `Bearer ${tokenA}` })
        .send({ tabla: 'gasto', id: copia })
        .expect(201);
      await insertar(ds, 'gasto', filaGasto(a, { id_gasto_origen: origen }));
    });
  });

  describe('AuditoriaSubscriber con la base inmutable (R1, decisión 188)', () => {
    const cuerpo = async (extra: Record<string, number> = {}) => ({
      idCompra: await insertar(ds, 'compra', filaCompra(a)),
      idCuentaDebe: a.cuentas.INVENTARIO.idCuenta,
      idProducto: a.idProducto,
      idCuentaHaber: a.cuentas.CAJA.idCuenta,
      numero: siguienteNumero(),
      ...extra,
    });

    it('save(create()) de un asiento y sus líneas pone id_negocio y usuario_registro del contexto', async () => {
      const res = await http()
        .post('/api/prueba-nucleo/asiento')
        .set({ Authorization: `Bearer ${tokenA}` })
        .send(await cuerpo())
        .expect(201);
      const id = (res.body as { idAsiento: number }).idAsiento;
      const filas = await ds.query<
        { id_negocio: number; usuario_registro: number }[]
      >(
        `SELECT id_negocio, usuario_registro FROM asiento WHERE id_asiento = $1
         UNION ALL
         SELECT id_negocio, usuario_registro FROM asiento_detalle WHERE id_asiento = $1`,
        [id],
      );
      expect(filas).toEqual([
        { id_negocio: a.idNegocio, usuario_registro: duenoA.idUsuario },
        { id_negocio: a.idNegocio, usuario_registro: duenoA.idUsuario },
        { id_negocio: a.idNegocio, usuario_registro: duenoA.idUsuario },
      ]);
    });

    it('una fila con el id_negocio de otro negocio da 500 (NegocioIncorrectoError) y no queda nada', async () => {
      const asientos = await contar('asiento');
      await http()
        .post('/api/prueba-nucleo/asiento')
        .set({ Authorization: `Bearer ${tokenA}` })
        .send(await cuerpo({ idNegocio: b.idNegocio }))
        .expect(500);
      expect(await contar('asiento')).toBe(asientos);
    });
  });
});

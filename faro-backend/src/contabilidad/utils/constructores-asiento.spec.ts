import { readFileSync } from 'fs';
import { join } from 'path';
import { Decimal } from 'decimal.js';
import type { AsientoConstruido } from '../types/asiento.types';
import {
  asientoAjuste,
  asientoCompra,
  asientoCostoVenta,
  asientoGasto,
  asientoInventarioInicial,
  asientoVenta,
  glosaDeReversion,
  invertir,
  recortarGlosa,
  unirAsientos,
} from './constructores-asiento';
import { desglosarImpuestos } from './impuestos';
import { validarAsientoConstruido } from './reglas-asiento';

const d = (v: Decimal.Value) => new Decimal(v);
const P1 = 11;
const P2 = 12;
const CUENTA_ALQUILER = 501;

/** `[cuenta, producto, debe, haber]`: la cuenta por `codigo_sistema` o `#id`. */
const filas = (asiento: AsientoConstruido) =>
  asiento.lineas.map(({ cuenta, idProducto, debe, haber }) => [
    'codigoSistema' in cuenta ? cuenta.codigoSistema : `#${cuenta.idCuenta}`,
    idProducto,
    debe.toFixed(2),
    haber.toFixed(2),
  ]);

const compraDe100 = (conFactura: boolean, medioPago: 'EFECTIVO' | 'BANCO') => {
  const r = desglosarImpuestos([{ bruto: d(100), descuento: d(0) }], {
    iva: d(conFactura ? '0.13' : 0),
    it: d(0),
  });
  return asientoCompra({
    numero: 12,
    medioPago,
    totalIva: r.totalIva,
    totalNeto: r.totalNeto,
    lineas: [{ idProducto: P1, neto: r.lineas[0].neto }],
  });
};

const ventaDe100 = (general: boolean) => {
  const r = desglosarImpuestos([{ bruto: d(100), descuento: d(0) }], {
    iva: d(general ? '0.13' : 0),
    it: d(general ? '0.03' : 0),
  });
  return asientoVenta({
    numero: 45,
    medioPago: 'EFECTIVO',
    totalBruto: r.totalBruto,
    totalDescuento: r.totalDescuento,
    totalIva: r.totalIva,
    totalIt: r.totalIt,
    lineas: [{ idProducto: P1, neto: r.lineas[0].neto, it: r.lineas[0].it }],
  });
};

const gastoDe100 = (conFactura: boolean) =>
  asientoGasto({
    numero: 3,
    descripcion: 'Alquiler de diciembre',
    medioPago: 'BANCO',
    idCuentaGasto: CUENTA_ALQUILER,
    bruto: d(100),
    iva: d(conFactura ? 13 : 0),
    neto: d(conFactura ? 87 : 100),
  });

/** Spec §5.9, con monto 100 y costo 60. */
describe('Constructores de asientos: cada fila de spec §5.9', () => {
  it.each<
    [string, () => AsientoConstruido, string, (string | number | null)[][]]
  >([
    [
      'Inventario inicial',
      () =>
        asientoInventarioInicial({
          numero: 1,
          lineas: [{ idProducto: P1, signo: 1, valor: d(60) }],
        }),
      'Inventario inicial (ajuste N° 1)',
      [
        ['INVENTARIO', P1, '60.00', '0.00'],
        ['CAPITAL', null, '0.00', '60.00'],
      ],
    ],
    [
      'Compra con factura (General)',
      () => compraDe100(true, 'EFECTIVO'),
      'Compra N° 12',
      [
        ['INVENTARIO', P1, '87.00', '0.00'],
        ['CREDITO_FISCAL_IVA', null, '13.00', '0.00'],
        ['CAJA', null, '0.00', '100.00'],
      ],
    ],
    [
      'Compra sin factura, o Simplificado (por banco)',
      () => compraDe100(false, 'BANCO'),
      'Compra N° 12',
      [
        ['INVENTARIO', P1, '100.00', '0.00'],
        ['BANCOS', null, '0.00', '100.00'],
      ],
    ],
    [
      'Venta (General)',
      () => ventaDe100(true),
      'Venta N° 45',
      [
        ['CAJA', null, '100.00', '0.00'],
        ['IT_GASTO', P1, '3.00', '0.00'],
        ['VENTAS', P1, '0.00', '87.00'],
        ['DEBITO_FISCAL_IVA', null, '0.00', '13.00'],
        ['IT_POR_PAGAR', null, '0.00', '3.00'],
      ],
    ],
    [
      'Venta (Simplificado)',
      () => ventaDe100(false),
      'Venta N° 45',
      [
        ['CAJA', null, '100.00', '0.00'],
        ['VENTAS', P1, '0.00', '100.00'],
      ],
    ],
    [
      'Costo de la venta',
      () =>
        asientoCostoVenta({
          numero: 45,
          lineas: [{ idProducto: P1, costo: d(60) }],
        }),
      'Costo de la venta N° 45',
      [
        ['COSTO_VENTAS', P1, '60.00', '0.00'],
        ['INVENTARIO', P1, '0.00', '60.00'],
      ],
    ],
    [
      'Gasto con factura (General)',
      () => gastoDe100(true),
      'Gasto N° 3 · Alquiler de diciembre',
      [
        [`#${CUENTA_ALQUILER}`, null, '87.00', '0.00'],
        ['CREDITO_FISCAL_IVA', null, '13.00', '0.00'],
        ['BANCOS', null, '0.00', '100.00'],
      ],
    ],
    [
      'Gasto sin factura, o Simplificado',
      () => gastoDe100(false),
      'Gasto N° 3 · Alquiler de diciembre',
      [
        [`#${CUENTA_ALQUILER}`, null, '100.00', '0.00'],
        ['BANCOS', null, '0.00', '100.00'],
      ],
    ],
    [
      'Ajuste negativo (merma)',
      () =>
        asientoAjuste({
          numero: 7,
          tipo: 'MERMA',
          lineas: [{ idProducto: P1, signo: -1, valor: d(60) }],
        }),
      'Ajuste de inventario N° 7 (MERMA)',
      [
        ['PERDIDAS_INVENTARIO', P1, '60.00', '0.00'],
        ['INVENTARIO', P1, '0.00', '60.00'],
      ],
    ],
    [
      'Ajuste positivo (sobrante)',
      () =>
        asientoAjuste({
          numero: 8,
          tipo: 'SOBRANTE',
          lineas: [{ idProducto: P1, signo: 1, valor: d(60) }],
        }),
      'Ajuste de inventario N° 8 (SOBRANTE)',
      [
        ['INVENTARIO', P1, '60.00', '0.00'],
        ['SOBRANTES', P1, '0.00', '60.00'],
      ],
    ],
  ])('%s', (_operacion, construir, glosa, esperado) => {
    const asiento = construir();
    expect(asiento.glosa).toBe(glosa);
    expect(filas(asiento)).toEqual(esperado);
    expect(() => validarAsientoConstruido(asiento)).not.toThrow();
  });

  it('venta General + costo: un solo asiento con la glosa de la venta (decisión 170)', () => {
    const unido = unirAsientos(
      ventaDe100(true),
      asientoCostoVenta({
        numero: 45,
        lineas: [{ idProducto: P1, costo: d(60) }],
      }),
    );
    expect(unido.glosa).toBe('Venta N° 45');
    expect(filas(unido)).toHaveLength(7);
    expect(() => validarAsientoConstruido(unido)).not.toThrow();
  });

  it('Ventas[i] − IT[i] = neto de la línea (VN_i, spec §5.10)', () => {
    const venta = ventaDe100(true);
    const de = (codigo: string) =>
      venta.lineas.find(
        (l) => 'codigoSistema' in l.cuenta && l.cuenta.codigoSistema === codigo,
      );
    expect(de('VENTAS')!.haber.minus(de('IT_GASTO')!.debe).toFixed(2)).toBe(
      '84.00',
    );
  });
});

describe('Constructores de asientos: varias líneas, centavos y ceros', () => {
  it('venta con dos productos y centavos: una línea [p] por producto, impuestos sumados y cuadra', () => {
    const r = desglosarImpuestos(
      [
        { bruto: d('33.33'), descuento: d(0) },
        { bruto: d('66.67'), descuento: d(0) },
      ],
      { iva: d('0.13'), it: d('0.03') },
    );
    const venta = asientoVenta({
      numero: 46,
      medioPago: 'BANCO',
      totalBruto: r.totalBruto,
      totalDescuento: r.totalDescuento,
      totalIva: r.totalIva,
      totalIt: r.totalIt,
      lineas: [
        { idProducto: P1, neto: r.lineas[0].neto, it: r.lineas[0].it },
        { idProducto: P2, neto: r.lineas[1].neto, it: r.lineas[1].it },
      ],
    });
    expect(filas(venta).map(([c, p]) => [c, p])).toEqual([
      ['BANCOS', null],
      ['IT_GASTO', P1],
      ['IT_GASTO', P2],
      ['VENTAS', P1],
      ['VENTAS', P2],
      ['DEBITO_FISCAL_IVA', null],
      ['IT_POR_PAGAR', null],
    ]);
    expect(() => validarAsientoConstruido(venta)).not.toThrow();
  });

  it('un conteo con los dos signos va en un asiento', () => {
    const ajuste = asientoAjuste({
      numero: 9,
      tipo: 'CONTEO',
      lineas: [
        { idProducto: P1, signo: -1, valor: d('1.25') },
        { idProducto: P2, signo: 1, valor: d('0.75') },
      ],
    });
    expect(filas(ajuste)).toEqual([
      ['PERDIDAS_INVENTARIO', P1, '1.25', '0.00'],
      ['INVENTARIO', P1, '0.00', '1.25'],
      ['INVENTARIO', P2, '0.75', '0.00'],
      ['SOBRANTES', P2, '0.00', '0.75'],
    ]);
  });

  it('omite las líneas en cero: una compra sin factura no lleva crédito fiscal', () => {
    expect(filas(compraDe100(false, 'EFECTIVO')).map(([c]) => c)).not.toContain(
      'CREDITO_FISCAL_IVA',
    );
  });

  it('un documento de valor cero da un asiento sin líneas (decisión 191)', () => {
    expect(
      asientoAjuste({
        numero: 10,
        tipo: 'SOBRANTE',
        lineas: [{ idProducto: P1, signo: 1, valor: d(0) }],
      }).lineas,
    ).toEqual([]);
    expect(
      asientoCompra({
        numero: 13,
        medioPago: 'EFECTIVO',
        totalIva: d(0),
        totalNeto: d(0),
        lineas: [{ idProducto: P1, neto: d(0) }],
      }).lineas,
    ).toEqual([]);
  });

  it('un documento que no cuadra con sus líneas da un asiento descuadrado', () => {
    const compra = asientoCompra({
      numero: 14,
      medioPago: 'EFECTIVO',
      totalIva: d(13),
      totalNeto: d(87),
      lineas: [{ idProducto: P1, neto: d('86.99') }],
    });
    expect(() => validarAsientoConstruido(compra)).toThrow('no cuadra');
  });

  it('el inventario inicial no admite salidas, y un ajuste no es INICIAL', () => {
    expect(() =>
      asientoInventarioInicial({
        numero: 1,
        lineas: [{ idProducto: P1, signo: -1, valor: d(1) }],
      }),
    ).toThrow('solo tiene entradas');
    expect(() =>
      asientoAjuste({
        numero: 1,
        tipo: 'INICIAL' as never,
        lineas: [{ idProducto: P1, signo: 1, valor: d(1) }],
      }),
    ).toThrow('asientoInventarioInicial');
  });
});

describe('unirAsientos, invertir y glosas', () => {
  it('invertir cambia debe y haber y conserva lo demás', () => {
    const compra = compraDe100(true, 'EFECTIVO');
    const inverso = invertir(compra.lineas);
    expect(inverso.map((l) => [l.cuenta, l.idProducto])).toEqual(
      compra.lineas.map((l) => [l.cuenta, l.idProducto]),
    );
    inverso.forEach((l, i) => {
      expect(l.debe.equals(compra.lineas[i].haber)).toBe(true);
      expect(l.haber.equals(compra.lineas[i].debe)).toBe(true);
    });
  });

  it('la glosa se recorta a 300 caracteres (también con emojis)', () => {
    const larga = 'á'.repeat(400);
    expect(Array.from(gastoDe100(true).glosa).length).toBeLessThanOrEqual(300);
    expect(Array.from(recortarGlosa('😀'.repeat(301)))).toHaveLength(300);
    expect(Array.from(glosaDeReversion(1, larga))).toHaveLength(300);
    expect(glosaDeReversion(12, 'Compra N° 3')).toBe(
      'Reversión del asiento N° 12 · Compra N° 3',
    );
  });
});

describe('Guarda: los constructores no escriben códigos contables', () => {
  it('constructores-asiento.ts no contiene un código como 1.1.4.01', () => {
    const fuente = readFileSync(
      join(__dirname, 'constructores-asiento.ts'),
      'utf8',
    );
    expect(fuente).not.toMatch(/\d\.\d\.\d/);
  });
});

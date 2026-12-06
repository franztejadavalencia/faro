import { Decimal } from 'decimal.js';
import { validarAsientoConstruido } from '@contabilidad/utils/reglas-asiento';
import {
  armarVenta,
  construidoDeVenta,
  LineaVentaEntrada,
  lineaDePos,
  lineaResumida,
} from './venta';

const d = (v: Decimal.Value) => new Decimal(v);
const GENERAL = { iva: d('0.13'), it: d('0.03') };
const SIMPLIFICADO = { iva: d(0), it: d(0) };
const texto = (v: Decimal, decimales = 2) => v.toFixed(decimales);

const linea = (
  idProducto: number,
  bruto: Decimal.Value,
  costo: Decimal.Value,
  cantidad: Decimal.Value = 1,
): LineaVentaEntrada => ({
  idProducto,
  cantidad: d(cantidad),
  precioUnitario: d(bruto).div(cantidad),
  bruto: d(bruto),
  costo: d(costo),
});

describe('el bruto de cada línea', () => {
  it('POS (decisión 206): el precio del catálogo y el bruto redondeado', () => {
    const l = lineaDePos(d('1.5'), d('3.33'));
    expect(texto(l.precioUnitario, 4)).toBe('3.3300');
    expect(texto(l.bruto)).toBe('5.00'); // 4,995 → 5,00
    expect(texto(lineaDePos(d(3), d('10.00')).bruto)).toBe('30.00');
  });

  it('resumida (decisión 207): el importe exacto y el precio informativo', () => {
    const l = lineaResumida(d(300), d(100));
    expect(texto(l.bruto)).toBe('100.00');
    expect(texto(l.precioUnitario, 4)).toBe('0.3333');
  });
});

describe('armarVenta', () => {
  it('General, 100 con costo 60: IVA 13, IT 3, VN 84 y CV 60', () => {
    const v = armarVenta([linea(1, 100, 60, 10)], GENERAL);
    const [l] = v.lineas;
    expect(
      [l.bruto, l.iva, l.it, l.neto, l.costo].map((x) => texto(x)),
    ).toEqual(['100.00', '13.00', '3.00', '84.00', '60.00']);
    expect(
      [v.totalBruto, v.totalIva, v.totalIt, v.totalNeto, v.totalCosto].map(
        (x) => texto(x),
      ),
    ).toEqual(['100.00', '13.00', '3.00', '84.00', '60.00']);
  });

  it('Simplificado: sin impuestos, la venta neta es lo cobrado', () => {
    const v = armarVenta([linea(1, 100, 60)], SIMPLIFICADO);
    expect([v.totalIva, v.totalIt, v.totalNeto].map((x) => texto(x))).toEqual([
      '0.00',
      '0.00',
      '100.00',
    ]);
  });

  it('varias líneas con centavos: IVA e IT del total por mayor resto y Σ líneas = totales', () => {
    const v = armarVenta(
      [linea(1, '33.33', 20), linea(2, '33.33', 20), linea(3, '33.33', 20)],
      GENERAL,
    );
    expect(v.lineas.map((l) => texto(l.iva))).toEqual(['4.34', '4.33', '4.33']);
    expect(texto(v.totalIva)).toBe('13.00');
    expect(texto(v.totalIt)).toBe('3.00');
    const suma = (k: 'bruto' | 'iva' | 'it' | 'neto' | 'costo') =>
      v.lineas.reduce((s, l) => s.plus(l[k]), d(0));
    expect(suma('it').equals(v.totalIt)).toBe(true);
    expect(suma('neto').equals(v.totalNeto)).toBe(true);
    expect(suma('costo').equals(v.totalCosto)).toBe(true);
    expect(
      v.totalNeto.equals(v.totalBruto.minus(v.totalIva).minus(v.totalIt)),
    ).toBe(true);
  });

  it('el neto nunca es negativo (decisión 192): un centavo de 0,01 no recibe impuesto', () => {
    const v = armarVenta(
      [linea(1, '0.01', 0), linea(2, '0.01', 0), linea(3, '6.23', 1)],
      GENERAL,
    );
    for (const l of v.lineas) expect(l.neto.isNegative()).toBe(false);
  });
});

describe('construidoDeVenta (decisión 170: un asiento)', () => {
  it('General: Caja 100, IT 3 [p], Costo 60 [p] / Ventas 87 [p], DF 13, IT por pagar 3, Inventario 60 [p]', () => {
    const v = armarVenta([linea(7, 100, 60, 10)], GENERAL);
    const asiento = construidoDeVenta({
      numero: 4,
      medioPago: 'EFECTIVO',
      ...v,
    });
    expect(asiento.glosa).toBe('Venta N° 4');
    expect(
      asiento.lineas.map((l) => [
        'codigoSistema' in l.cuenta
          ? l.cuenta.codigoSistema
          : l.cuenta.idCuenta,
        l.idProducto,
        texto(l.debe),
        texto(l.haber),
      ]),
    ).toEqual([
      ['CAJA', null, '100.00', '0.00'],
      ['IT_GASTO', 7, '3.00', '0.00'],
      ['VENTAS', 7, '0.00', '87.00'],
      ['DEBITO_FISCAL_IVA', null, '0.00', '13.00'],
      ['IT_POR_PAGAR', null, '0.00', '3.00'],
      ['COSTO_VENTAS', 7, '60.00', '0.00'],
      ['INVENTARIO', 7, '0.00', '60.00'],
    ]);
    expect(() => validarAsientoConstruido(asiento)).not.toThrow();
  });

  it('Simplificado con BANCO y varias líneas: cuadra; un regalo sin costo no tiene líneas (191)', () => {
    const v = armarVenta(
      [linea(1, '10.01', '3.33', 2), linea(2, '20.02', '7.77', 5)],
      SIMPLIFICADO,
    );
    const asiento = construidoDeVenta({ numero: 1, medioPago: 'BANCO', ...v });
    expect(asiento.lineas[0].cuenta).toEqual({ codigoSistema: 'BANCOS' });
    expect(() => validarAsientoConstruido(asiento)).not.toThrow();
    const regalo = armarVenta([linea(1, 0, 0)], GENERAL);
    expect(
      construidoDeVenta({ numero: 2, medioPago: 'EFECTIVO', ...regalo }).lineas,
    ).toEqual([]);
  });
});

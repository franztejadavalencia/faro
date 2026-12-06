import { Decimal } from 'decimal.js';
import { validarAsientoConstruido } from '@contabilidad/utils/reglas-asiento';
import { armarCompra, construidoDeCompra } from './compra';

const d = (v: Decimal.Value) => new Decimal(v);
const CON_FACTURA = { iva: d('0.13'), it: d(0) };
const SIN_FACTURA = { iva: d(0), it: d(0) };
const texto = (v: Decimal, decimales = 2) => v.toFixed(decimales);

describe('armarCompra (decisión 204: cantidad e importe)', () => {
  it('100 con factura: bruto 100, IVA 13, neto 87 y el costo unitario del neto', () => {
    const c = armarCompra(
      [{ idProducto: 1, cantidad: d(10), importe: d(100) }],
      CON_FACTURA,
    );
    const [l] = c.lineas;
    expect([l.bruto, l.iva, l.neto].map((v) => texto(v))).toEqual([
      '100.00',
      '13.00',
      '87.00',
    ]);
    expect(texto(l.precioUnitario, 4)).toBe('10.0000');
    expect(texto(l.costoUnitario, 4)).toBe('8.7000');
    expect(
      [c.totalBruto, c.totalIva, c.totalNeto].map((v) => texto(v)),
    ).toEqual(['100.00', '13.00', '87.00']);
  });

  it('sin factura: el neto es lo pagado', () => {
    const c = armarCompra(
      [{ idProducto: 1, cantidad: d(3), importe: d(10) }],
      SIN_FACTURA,
    );
    expect(texto(c.totalNeto)).toBe('10.00');
    expect(texto(c.lineas[0].costoUnitario, 4)).toBe('3.3333');
  });

  it('el importe va exacto: 300 u. por 100,00 dan bruto 100,00 (no 99,99)', () => {
    const c = armarCompra(
      [{ idProducto: 1, cantidad: d(300), importe: d(100) }],
      SIN_FACTURA,
    );
    expect(texto(c.totalBruto)).toBe('100.00');
    expect(texto(c.lineas[0].precioUnitario, 4)).toBe('0.3333');
  });

  it('varias líneas con centavos: IVA del total por mayor resto y Σ líneas = totales', () => {
    const c = armarCompra(
      [
        { idProducto: 1, cantidad: d(1), importe: d('33.33') },
        { idProducto: 2, cantidad: d(1), importe: d('33.33') },
        { idProducto: 3, cantidad: d(1), importe: d('33.33') },
      ],
      CON_FACTURA,
    );
    expect(c.lineas.map((l) => texto(l.iva))).toEqual(['4.34', '4.33', '4.33']);
    expect(texto(c.totalIva)).toBe('13.00');
    const suma = (k: 'bruto' | 'iva' | 'neto') =>
      c.lineas.reduce((s, l) => s.plus(l[k]), d(0));
    expect(suma('bruto').equals(c.totalBruto)).toBe(true);
    expect(suma('iva').equals(c.totalIva)).toBe(true);
    expect(suma('neto').equals(c.totalNeto)).toBe(true);
    expect(c.totalNeto.equals(c.totalBruto.minus(c.totalIva))).toBe(true);
  });

  it('el asiento desde lo armado cuadra; una compra bonificada no tiene líneas (191)', () => {
    const c = armarCompra(
      [
        { idProducto: 1, cantidad: d(2), importe: d('10.01') },
        { idProducto: 2, cantidad: d(5), importe: d('20.02') },
      ],
      CON_FACTURA,
    );
    const asiento = construidoDeCompra({
      numero: 1,
      medioPago: 'BANCO',
      totalIva: c.totalIva,
      totalNeto: c.totalNeto,
      lineas: c.lineas,
    });
    expect(() => validarAsientoConstruido(asiento)).not.toThrow();
    const gratis = armarCompra(
      [{ idProducto: 1, cantidad: d(2), importe: d(0) }],
      CON_FACTURA,
    );
    expect(
      construidoDeCompra({
        numero: 2,
        medioPago: 'EFECTIVO',
        totalIva: gratis.totalIva,
        totalNeto: gratis.totalNeto,
        lineas: gratis.lineas,
      }).lineas,
    ).toEqual([]);
  });
});

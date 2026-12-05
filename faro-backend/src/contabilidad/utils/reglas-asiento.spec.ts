import { Decimal } from 'decimal.js';
import { AsientoDescuadradoError } from '../errors/asiento-descuadrado.error';
import type { LineaConstruida } from '../types/asiento.types';
import {
  errorDeFechaReversion,
  validarAsientoConstruido,
} from './reglas-asiento';

const linea = (debe: Decimal.Value, haber: Decimal.Value): LineaConstruida => ({
  cuenta: { codigoSistema: 'CAJA' },
  idProducto: null,
  debe: new Decimal(debe),
  haber: new Decimal(haber),
});
const validar =
  (...lineas: LineaConstruida[]) =>
  () =>
    validarAsientoConstruido({ glosa: 'Prueba', lineas });

describe('validarAsientoConstruido (paso 2 de registrar)', () => {
  it('acepta un asiento cuadrado de 2 o más líneas', () => {
    expect(
      validar(linea(100, 0), linea(0, '87.00'), linea(0, 13)),
    ).not.toThrow();
  });

  it.each([
    ['sin líneas', [], 'al menos 2'],
    ['una sola línea', [linea(1, 0)], 'al menos 2'],
    ['los dos lados en una línea', [linea(1, 1), linea(0, 0)], 'un solo lado'],
    [
      'una línea en cero',
      [linea(1, 0), linea(0, 1), linea(0, 0)],
      'un solo lado',
    ],
    ['un monto negativo', [linea(-1, 0), linea(0, -1)], 'un solo lado'],
    [
      'más de 2 decimales',
      [linea('1.001', 0), linea(0, '1.001')],
      '2 decimales',
    ],
    ['descuadre de 0,01', [linea('100.00', 0), linea(0, '99.99')], 'no cuadra'],
  ])('rechaza %s con AsientoDescuadradoError', (_caso, lineas, mensaje) => {
    const llamar = validar(...lineas);
    expect(llamar).toThrow(AsientoDescuadradoError);
    expect(llamar).toThrow(mensaje);
  });
});

describe('errorDeFechaReversion (decisión 55)', () => {
  const original = { numero: 7, fecha: '2026-11-15' };

  it.each(['2026-11-15', '2026-11-30'])('acepta %s', (fecha) => {
    expect(errorDeFechaReversion(fecha, original)).toBeNull();
  });

  it.each([
    [
      'anterior al original',
      '2026-11-14',
      'anterior a la del asiento N° 7 (15/11/2026)',
    ],
    ['de otro mes', '2026-12-01', 'mismo mes que el asiento N° 7 (11/2026)'],
    ['inválida', '2026-11-31', 'no es válida'],
  ])('rechaza una fecha %s', (_caso, fecha, mensaje) => {
    expect(errorDeFechaReversion(fecha, original)).toContain(mensaje);
  });
});

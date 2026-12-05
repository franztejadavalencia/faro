import 'reflect-metadata';
import { Decimal } from 'decimal.js';
import {
  aCantidad,
  aMonto,
  datosDePagina,
  FORMATO_CANTIDAD,
  FORMATO_MONTO,
  FORMATO_PORCENTAJE,
} from './numeros';

describe('formatos numéricos de entrada', () => {
  it('monto: hasta 2 decimales, sin signo ni texto', () => {
    for (const ok of ['0', '8', '8.5', '8.50', '999999999999.99']) {
      expect(FORMATO_MONTO.test(ok)).toBe(true);
    }
    for (const mal of ['-1', '1.234', 'abc', '', '1,5', '1e3', ' 1']) {
      expect(FORMATO_MONTO.test(mal)).toBe(false);
    }
  });

  it('cantidad: hasta 3 decimales', () => {
    expect(FORMATO_CANTIDAD.test('2.500')).toBe(true);
    expect(FORMATO_CANTIDAD.test('2.5001')).toBe(false);
  });

  it('porcentaje: hasta 3 enteros y 2 decimales', () => {
    expect(FORMATO_PORCENTAJE.test('33.33')).toBe(true);
    expect(FORMATO_PORCENTAJE.test('100')).toBe(true);
    expect(FORMATO_PORCENTAJE.test('33.333')).toBe(false);
  });
});

describe('aMonto y aCantidad', () => {
  it('devuelven string con su escala', () => {
    expect(aMonto(new Decimal('8.5'))).toBe('8.50');
    expect(aCantidad(new Decimal('2.5'))).toBe('2.500');
  });
});

describe('datosDePagina', () => {
  it('usa la página 1 y el tamaño por defecto', () => {
    expect(datosDePagina({})).toEqual({ pagina: 1, tamano: 50, saltar: 0 });
  });

  it('salta las páginas anteriores y topa el tamaño en 100', () => {
    expect(datosDePagina({ pagina: 3, tamano: 20 })).toMatchObject({
      saltar: 40,
    });
    expect(datosDePagina({ tamano: 5000 }).tamano).toBe(100);
  });
});

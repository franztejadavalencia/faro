import {
  aEscala,
  centavosATexto,
  importeDeLinea,
  nombreDeMedioPagoPos,
  restarUno,
  sinStock,
  sumarUno,
  superaStock,
  totalDelCarrito,
  vuelto,
} from './carrito.util';

describe('carrito.util', () => {
  describe('aEscala', () => {
    it('escala con coma o punto y rellena los decimales que faltan', () => {
      expect(aEscala('2,5', 3)).toBe(2500n);
      expect(aEscala('8.50', 2)).toBe(850n);
      expect(aEscala(' 3 ', 2)).toBe(300n);
      expect(aEscala('0.125', 3)).toBe(125n);
    });

    it('rechaza lo que no es un número o trae más decimales', () => {
      expect(aEscala('', 2)).toBeNull();
      expect(aEscala('abc', 2)).toBeNull();
      expect(aEscala('-1', 2)).toBeNull();
      expect(aEscala('1.234', 2)).toBeNull();
    });
  });

  describe('importeDeLinea (la regla del backend: ROUND_HALF_UP a 2 decimales)', () => {
    // Casos con medios centavos: en punto flotante 1.005 y 0.015 no redondean hacia arriba.
    it('3 × 0.335 = 1.005 → 1.01', () => {
      expect(importeDeLinea('0.335', '3.00')).toBe(101n);
      expect(importeDeLinea('3', '0.335')).toBeNull(); // el precio del catálogo tiene 2 decimales
    });

    it('0.125 kg × 8.50 = 1.0625 → 1.06', () => {
      expect(importeDeLinea('0.125', '8.50')).toBe(106n);
    });

    it('medios exactos suben: 1.5 × 0.01 = 0.015 → 0.02 y 0.005 × 1.00 = 0.005 → 0.01', () => {
      expect(importeDeLinea('1.5', '0.01')).toBe(2n);
      expect(importeDeLinea('0.005', '1.00')).toBe(1n);
    });

    it('lo que no llega a medio baja: 0.004 × 1.00 = 0.004 → 0.00', () => {
      expect(importeDeLinea('0.004', '1.00')).toBe(0n);
    });

    it('enteros y cantidades grandes', () => {
      expect(importeDeLinea('10', '2.00')).toBe(2000n);
      expect(importeDeLinea('2', '8.50')).toBe(1700n);
      expect(importeDeLinea('999999999', '1.00')).toBe(99999999900n);
    });
  });

  describe('totalDelCarrito', () => {
    it('suma los importes ya redondeados por línea, no el total sin redondear', () => {
      // 0.005 × 1.00 = 0.01 por línea; dos líneas = 0.02 (no 0.01 = redondear 0.010 una sola vez).
      expect(
        totalDelCarrito([
          { cantidad: '0.005', precio: '1.00' },
          { cantidad: '0.005', precio: '1.00' },
        ]),
      ).toBe('0.02');
    });

    it('el ejemplo de la defensa: 2 refrescos y 10 panes', () => {
      expect(
        totalDelCarrito([
          { cantidad: '2', precio: '5.00' },
          { cantidad: '10', precio: '3.00' },
        ]),
      ).toBe('40.00');
    });

    it('un carrito vacío o con líneas inválidas da cero', () => {
      expect(totalDelCarrito([])).toBe('0.00');
      expect(totalDelCarrito([{ cantidad: 'x', precio: '5.00' }])).toBe('0.00');
    });
  });

  describe('centavosATexto', () => {
    it('da siempre 2 decimales', () => {
      expect(centavosATexto(0n)).toBe('0.00');
      expect(centavosATexto(5n)).toBe('0.05');
      expect(centavosATexto(123456n)).toBe('1234.56');
      expect(centavosATexto(-250n)).toBe('-2.50');
    });
  });

  describe('vuelto', () => {
    it('recibido mayor que el total: el vuelto', () => {
      expect(vuelto('50', '40.00')).toEqual({ tipo: 'vuelto', monto: '10.00' });
      expect(vuelto('40,5', '40.00')).toEqual({
        tipo: 'vuelto',
        monto: '0.50',
      });
    });
    it('recibido justo y recibido de menos', () => {
      expect(vuelto('40', '40.00')).toEqual({ tipo: 'exacto', monto: '0.00' });
      expect(vuelto('30', '40.00')).toEqual({ tipo: 'falta', monto: '10.00' });
    });
    it('lo que no es un monto no da vuelto', () => {
      expect(vuelto('', '40.00')).toBeNull();
      expect(vuelto('abc', '40.00')).toBeNull();
      expect(vuelto('10.123', '40.00')).toBeNull();
    });
  });

  describe('sumarUno y restarUno', () => {
    it('suma 1 sin ceros de más, también en decimales', () => {
      expect(sumarUno('1')).toBe('2');
      expect(sumarUno('2.5')).toBe('3.5');
      expect(sumarUno('0.125')).toBe('1.125');
      expect(sumarUno('abc')).toBeNull();
    });
    it('resta 1 solo si sigue siendo mayor que 0', () => {
      expect(restarUno('3')).toBe('2');
      expect(restarUno('2.5')).toBe('1.5');
      expect(restarUno('1')).toBeNull();
      expect(restarUno('0.5')).toBeNull();
    });
  });

  describe('stock', () => {
    it('detecta producto sin stock y cantidad que lo supera, comparando en milésimas', () => {
      expect(sinStock('0.000')).toBeTrue();
      expect(sinStock('0.001')).toBeFalse();
      expect(superaStock('3', '2.999')).toBeTrue();
      expect(superaStock('3', '3.000')).toBeFalse();
      expect(superaStock('x', '3.000')).toBeFalse();
    });
  });

  it('nombra el medio de pago del POS', () => {
    expect(nombreDeMedioPagoPos('EFECTIVO')).toBe('Efectivo');
    expect(nombreDeMedioPagoPos('BANCO')).toBe('QR (banco)');
  });
});

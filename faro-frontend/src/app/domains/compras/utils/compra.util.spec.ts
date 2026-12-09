import {
  nombreDeMedioPago,
  sumarImportes,
  textoDeFactura,
} from './compra.util';

describe('compra.util', () => {
  it('nombra el medio de pago', () => {
    expect(nombreDeMedioPago('EFECTIVO')).toBe('Efectivo');
    expect(nombreDeMedioPago('BANCO')).toBe('Banco');
  });

  it('dice si lleva factura y su número', () => {
    expect(textoDeFactura({ conFactura: false, numeroFactura: null })).toBe(
      'Sin factura',
    );
    expect(textoDeFactura({ conFactura: true, numeroFactura: '1234' })).toBe(
      'Con factura N.º 1234',
    );
    expect(textoDeFactura({ conFactura: true, numeroFactura: null })).toBe(
      'Con factura',
    );
  });

  describe('sumarImportes', () => {
    it('suma exacta en centavos, con coma o punto', () => {
      expect(sumarImportes(['100', '0,5', '12.25'])).toBe('112.75');
      // En punto flotante 0,1 + 0,2 no da 0,3.
      expect(sumarImportes(['0.10', '0.20'])).toBe('0.30');
    });

    it('sin importes da cero con 2 decimales', () => {
      expect(sumarImportes([])).toBe('0.00');
      expect(sumarImportes([''])).toBe('0.00');
    });

    it('lo que no es un monto no suma', () => {
      expect(sumarImportes(['10', 'abc', '1.234', '-5', ' 2 '])).toBe('12.00');
    });

    it('no pierde precisión con montos grandes ni con muchas líneas', () => {
      expect(sumarImportes(['999999999999.99', '0.01'])).toBe(
        '1000000000000.00',
      );
      expect(sumarImportes(Array(200).fill('999999999999.99'))).toBe(
        '199999999999998.00',
      );
    });
  });
});

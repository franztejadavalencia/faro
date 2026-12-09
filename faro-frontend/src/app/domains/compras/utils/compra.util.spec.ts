import { nombreDeMedioPago, textoDeFactura } from './compra.util';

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
});

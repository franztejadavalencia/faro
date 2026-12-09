import { textoDeFactura } from './factura.util';

describe('textoDeFactura', () => {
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

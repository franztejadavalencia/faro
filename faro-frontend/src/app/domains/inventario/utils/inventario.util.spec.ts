import {
  etiquetaDeDocumento,
  moduloDeDocumento,
  rutaDeDocumento,
} from './inventario.util';

describe('inventario.util', () => {
  it('nombra el documento con su número', () => {
    expect(etiquetaDeDocumento({ tipo: 'COMPRA', id: 9, numero: 12 })).toBe(
      'Compra 12',
    );
    expect(etiquetaDeDocumento({ tipo: 'VENTA', id: 9, numero: 40 })).toBe(
      'Venta 40',
    );
    expect(
      etiquetaDeDocumento({ tipo: 'AJUSTE_INVENTARIO', id: 9, numero: 3 }),
    ).toBe('Ajuste 3');
  });

  it('el ajuste, la compra y la venta enlazan a su pantalla', () => {
    expect(
      rutaDeDocumento({ tipo: 'AJUSTE_INVENTARIO', id: 9, numero: 3 }),
    ).toEqual(['/ajustes-inventario', '9']);
    expect(rutaDeDocumento({ tipo: 'COMPRA', id: 9, numero: 3 })).toEqual([
      '/compras',
      '9',
    ]);
    expect(rutaDeDocumento({ tipo: 'VENTA', id: 9, numero: 3 })).toEqual([
      '/ventas',
      '9',
    ]);
  });

  it('el documento pide el módulo de su pantalla', () => {
    expect(
      moduloDeDocumento({ tipo: 'AJUSTE_INVENTARIO', id: 9, numero: 3 }),
    ).toBe('ajustes_inventario');
    expect(moduloDeDocumento({ tipo: 'COMPRA', id: 9, numero: 3 })).toBe(
      'compras',
    );
    expect(moduloDeDocumento({ tipo: 'VENTA', id: 9, numero: 3 })).toBe(
      'ventas',
    );
  });
});

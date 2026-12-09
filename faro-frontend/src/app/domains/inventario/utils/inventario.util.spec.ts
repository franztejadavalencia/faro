import {
  cantidadSinUnidad,
  etiquetaDeDocumento,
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

  it('solo el ajuste tiene ruta', () => {
    expect(
      rutaDeDocumento({ tipo: 'AJUSTE_INVENTARIO', id: 9, numero: 3 }),
    ).toEqual(['/ajustes-inventario', '9']);
    expect(rutaDeDocumento({ tipo: 'COMPRA', id: 9, numero: 3 })).toBeNull();
    expect(rutaDeDocumento({ tipo: 'VENTA', id: 9, numero: 3 })).toBeNull();
  });

  it('muestra la cantidad con coma y sin tocar la escala', () => {
    expect(cantidadSinUnidad('12.500')).toBe('12,500');
    expect(cantidadSinUnidad('-2.000')).toBe('-2,000');
    expect(cantidadSinUnidad('7')).toBe('7');
    expect(cantidadSinUnidad(undefined)).toBe('—');
    expect(cantidadSinUnidad('abc')).toBe('—');
  });
});

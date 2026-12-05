import { errorDeStockMinimo } from './producto';

describe('errorDeStockMinimo', () => {
  it('con UNIDAD exige un entero', () => {
    expect(errorDeStockMinimo('UNIDAD', '5')).toBeNull();
    expect(errorDeStockMinimo('UNIDAD', '5.000')).toBeNull();
    expect(errorDeStockMinimo('UNIDAD', '0')).toBeNull();
    expect(errorDeStockMinimo('UNIDAD', '1.5')).toBe(
      'Un producto por unidad lleva un stock mínimo entero.',
    );
  });

  it('con otra unidad admite hasta 3 decimales', () => {
    for (const unidad of ['KILOGRAMO', 'LITRO', 'METRO'] as const) {
      expect(errorDeStockMinimo(unidad, '1.5')).toBeNull();
    }
  });
});

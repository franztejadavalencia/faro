import {
  cantidadLegible,
  esCantidadValida,
  esEntero,
  esMontoValido,
  nombreDeUnidad,
  normalizarNumero,
} from './producto.util';

describe('producto.util', () => {
  it('valida montos con hasta 2 decimales, con punto o coma', () => {
    expect(esMontoValido('12.50')).toBeTrue();
    expect(esMontoValido(' 12,5 ')).toBeTrue();
    expect(esMontoValido('0')).toBeTrue();
    expect(esMontoValido('12.505')).toBeFalse();
    expect(esMontoValido('-1')).toBeFalse();
    expect(esMontoValido('')).toBeFalse();
    expect(esMontoValido('abc')).toBeFalse();
  });

  it('valida cantidades con hasta 3 decimales', () => {
    expect(esCantidadValida('2.500')).toBeTrue();
    expect(esCantidadValida('2,5')).toBeTrue();
    expect(esCantidadValida('2.5001')).toBeFalse();
    expect(esCantidadValida('1234567890')).toBeFalse();
  });

  it('normaliza la coma y los espacios', () => {
    expect(normalizarNumero(' 3,25 ')).toBe('3.25');
  });

  it('el stock mínimo de una unidad debe ser entero', () => {
    expect(esEntero('3')).toBeTrue();
    expect(esEntero('3.000')).toBeTrue();
    expect(esEntero('3,0')).toBeTrue();
    expect(esEntero('3.5')).toBeFalse();
    expect(esEntero('0.001')).toBeFalse();
  });

  it('muestra las cantidades: por unidad sin ceros; por kilo con sus 3 decimales', () => {
    expect(cantidadLegible('12.000', 'UNIDAD')).toBe('12');
    expect(cantidadLegible('2.500', 'KILOGRAMO')).toBe('2,500');
    expect(cantidadLegible('0.000', 'LITRO')).toBe('0,000');
    expect(cantidadLegible('-3.000', 'UNIDAD')).toBe('-3');
    expect(cantidadLegible(undefined, 'UNIDAD')).toBe('—');
  });

  it('da el nombre de la unidad', () => {
    expect(nombreDeUnidad('KILOGRAMO')).toBe('Kilogramo');
  });
});

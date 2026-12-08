import { tasaComoPorcentaje } from './tasa.util';

describe('tasaComoPorcentaje', () => {
  it('mueve la coma dos lugares sobre el texto', () => {
    expect(tasaComoPorcentaje('0.1300')).toBe('13,00 %');
    expect(tasaComoPorcentaje('0.0300')).toBe('3,00 %');
    expect(tasaComoPorcentaje('0.0000')).toBe('0,00 %');
  });

  it('conserva los decimales que hagan falta', () => {
    expect(tasaComoPorcentaje('0.0275')).toBe('2,75 %');
    expect(tasaComoPorcentaje('0.1250')).toBe('12,50 %');
    expect(tasaComoPorcentaje('0.13')).toBe('13,00 %');
  });

  it('una tasa del 100 % o más también sale bien', () => {
    expect(tasaComoPorcentaje('1.0000')).toBe('100,00 %');
  });

  it('algo que no es una fracción da un guion', () => {
    expect(tasaComoPorcentaje('abc')).toBe('—');
    expect(tasaComoPorcentaje('')).toBe('—');
    expect(tasaComoPorcentaje(null)).toBe('—');
    expect(tasaComoPorcentaje('-0.1')).toBe('—');
  });
});

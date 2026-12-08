import {
  centesimasDe,
  porcentajeLegible,
  sumarPorcentajes,
  textoDeCentesimas,
} from './porcentaje.util';

describe('porcentaje.util', () => {
  it('pasa a centésimas enteras, con punto o coma, y vacío cuenta 0', () => {
    expect(centesimasDe('33.33')).toBe(3333);
    expect(centesimasDe('33,3')).toBe(3330);
    expect(centesimasDe('100')).toBe(10000);
    expect(centesimasDe('0.05')).toBe(5);
    expect(centesimasDe('')).toBe(0);
    expect(centesimasDe(null)).toBe(0);
  });

  it('rechaza lo que el backend rechazaría o lo que pasa de 100', () => {
    expect(centesimasDe('33.333')).toBeNull();
    expect(centesimasDe('abc')).toBeNull();
    expect(centesimasDe('-1')).toBeNull();
    expect(centesimasDe('100.01')).toBeNull();
    expect(centesimasDe('1000')).toBeNull();
  });

  it('da el texto de envío y el legible', () => {
    expect(textoDeCentesimas(3333)).toBe('33.33');
    expect(textoDeCentesimas(5)).toBe('0.05');
    expect(textoDeCentesimas(10000)).toBe('100.00');
    expect(porcentajeLegible(3330)).toBe('33,30');
  });

  it('suma exacta: 0.1 + 0.2 + 99.7 son 100 sin error de punto flotante', () => {
    const s = sumarPorcentajes(['0.1', '0.2', '99.7']);
    expect(s.centesimas).toBe(10000);
    expect(s.completo).toBeTrue();
    expect(s.faltan).toBe(0);
  });

  it('33.33 tres veces no llega: faltan 0,01', () => {
    const s = sumarPorcentajes(['33.33', '33.33', '33.33']);
    expect(s.completo).toBeFalse();
    expect(s.faltan).toBe(1);
  });

  it('se pasa de 100: cuántos sobran', () => {
    const s = sumarPorcentajes(['60', '50.5']);
    expect(s.completo).toBeFalse();
    expect(s.sobran).toBe(1050);
    expect(s.faltan).toBe(0);
  });

  it('un campo inválido anula la suma', () => {
    expect(sumarPorcentajes(['50', 'x']).centesimas).toBeNull();
    expect(sumarPorcentajes(['50', 'x']).completo).toBeFalse();
  });
});

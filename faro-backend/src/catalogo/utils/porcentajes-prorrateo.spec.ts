import {
  errorDePorcentajes,
  sumaCien,
  sumaDePorcentajes,
} from './porcentajes-prorrateo';

const p = (idLinea: number, porcentaje: string) => ({ idLinea, porcentaje });

describe('errorDePorcentajes', () => {
  it('acepta un juego que suma exactamente 100', () => {
    expect(errorDePorcentajes([p(1, '100')])).toBeNull();
    expect(errorDePorcentajes([p(1, '60'), p(2, '40')])).toBeNull();
  });

  it('suma con Decimal: 33,33 + 33,33 + 33,34 = 100 exacto, sin error de punto flotante', () => {
    expect(
      errorDePorcentajes([p(1, '33.33'), p(2, '33.33'), p(3, '33.34')]),
    ).toBeNull();
    // 0,1 + 0,2 con `number` no da 0,3: con Decimal sí.
    expect(sumaDePorcentajes([p(1, '0.1'), p(2, '0.2')]).equals('0.3')).toBe(
      true,
    );
  });

  it('rechaza 99,99 y 100,01 diciendo cuánto suman', () => {
    expect(errorDePorcentajes([p(1, '50'), p(2, '49.99')])).toBe(
      'Los porcentajes deben sumar 100 (suman 99.99).',
    );
    expect(errorDePorcentajes([p(1, '50'), p(2, '50.01')])).toBe(
      'Los porcentajes deben sumar 100 (suman 100.01).',
    );
  });

  it('rechaza un juego vacío', () => {
    expect(errorDePorcentajes([])).toBe(
      'Indique el porcentaje de al menos una línea.',
    );
  });

  it('rechaza una línea repetida, aunque la suma dé 100', () => {
    expect(errorDePorcentajes([p(1, '50'), p(1, '50')])).toBe(
      'Una línea no puede repetirse en el reparto.',
    );
  });

  it('rechaza 0, negativos y más de 100', () => {
    for (const valor of ['0', '-10', '100.5', '150']) {
      expect(errorDePorcentajes([p(1, valor), p(2, '50')])).toBe(
        'Cada porcentaje debe ser mayor que 0 y no pasar de 100.',
      );
    }
  });

  it('rechaza más de 2 decimales', () => {
    expect(errorDePorcentajes([p(1, '33.333'), p(2, '66.667')])).toBe(
      'Cada porcentaje admite como máximo 2 decimales.',
    );
  });
});

describe('sumaCien', () => {
  it('es true solo con 100 exacto', () => {
    expect(sumaCien([p(1, '70'), p(2, '30')])).toBe(true);
    expect(sumaCien([p(1, '70'), p(2, '29.99')])).toBe(false);
    expect(sumaCien([])).toBe(false);
  });
});

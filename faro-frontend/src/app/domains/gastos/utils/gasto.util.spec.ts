import { esMontoPositivo, mesAnteriorTexto } from './gasto.util';

describe('gasto.util', () => {
  it('el monto debe ser mayor que 0 y de hasta 2 decimales, con coma o punto', () => {
    expect(esMontoPositivo('350')).toBeTrue();
    expect(esMontoPositivo('350,5')).toBeTrue();
    expect(esMontoPositivo('0,01')).toBeTrue();
    expect(esMontoPositivo('0')).toBeFalse();
    expect(esMontoPositivo('0.00')).toBeFalse();
    expect(esMontoPositivo('10.123')).toBeFalse();
    expect(esMontoPositivo('')).toBeFalse();
    expect(esMontoPositivo('abc')).toBeFalse();
  });

  it('dice el mes anterior al de la fecha', () => {
    expect(mesAnteriorTexto('2026-12-09')).toBe('noviembre de 2026');
    expect(mesAnteriorTexto('2026-03-31')).toBe('febrero de 2026');
  });

  it('enero mira a diciembre del año anterior', () => {
    expect(mesAnteriorTexto('2027-01-01')).toBe('diciembre de 2026');
  });
});

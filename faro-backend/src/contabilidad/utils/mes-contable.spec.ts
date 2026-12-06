import {
  acumulaDesde,
  errorDeMes,
  inicioDeGestion,
  rangoDelMes,
  saldoSegun,
} from './mes-contable';

describe('mes contable (D12)', () => {
  it('rangoDelMes: del 1 al último día, también febrero bisiesto', () => {
    expect(rangoDelMes('2026-11')).toEqual({
      desde: '2026-11-01',
      hasta: '2026-11-30',
    });
    expect(rangoDelMes('2028-02')).toEqual({
      desde: '2028-02-01',
      hasta: '2028-02-29',
    });
    expect(rangoDelMes('2026-12').hasta).toBe('2026-12-31');
  });

  it('errorDeMes: ni futuro ni antes de fecha_inicio', () => {
    expect(errorDeMes('2026-12', '2026-11-15', '2026-12-20')).toBeNull();
    expect(errorDeMes('2026-11', '2026-11-15', '2026-12-20')).toBeNull();
    expect(errorDeMes('2027-01', '2026-11-15', '2026-12-20')).toContain(
      'todavía no empezó',
    );
    expect(errorDeMes('2026-10', '2026-11-15', '2026-12-20')).toContain(
      '2026-11',
    );
  });

  it('saldo por naturaleza: deudora debe − haber, acreedora haber − debe', () => {
    expect(saldoSegun('DEUDORA', '100', '30').toFixed(2)).toBe('70.00');
    expect(saldoSegun('ACREEDORA', '100', '30').toFixed(2)).toBe('-70.00');
    expect(saldoSegun('ACREEDORA', '0', '87').toFixed(2)).toBe('87.00');
  });

  it('decisión 214: las de resultados acumulan desde el 1 de enero; las de balance, desde siempre', () => {
    expect(inicioDeGestion('2027-03-15')).toBe('2027-01-01');
    expect(acumulaDesde('INGRESO', '2027-03-15')).toBe('2027-01-01');
    expect(acumulaDesde('GASTO', '2027-03-15')).toBe('2027-01-01');
    expect(acumulaDesde('COSTO', '2027-03-15')).toBe('2027-01-01');
    expect(acumulaDesde('ACTIVO', '2027-03-15')).toBeNull();
    expect(acumulaDesde('PATRIMONIO', '2027-03-15')).toBeNull();
  });
});

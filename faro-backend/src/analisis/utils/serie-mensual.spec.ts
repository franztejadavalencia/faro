import { Decimal } from 'decimal.js';
import {
  huboCambioDeRegimen,
  mesesDe,
  regimenDelMes,
  RegimenDelHistorial,
  sumarMeses,
  variacionDe,
} from './serie-mensual';

const d = (v: string) => new Decimal(v);

describe('variacionDe', () => {
  it('absoluta y en % sobre el anterior', () => {
    const v = variacionDe(d('84'), d('100'));
    expect(v.absoluta.toFixed(2)).toBe('-16.00');
    expect(v.porcentaje?.toFixed(2)).toBe('-16.00');
  });

  it('anterior 0 → % null, y la absoluta sigue', () => {
    const v = variacionDe(d('10'), d('0'));
    expect(v.absoluta.toFixed(2)).toBe('10.00');
    expect(v.porcentaje).toBeNull();
    expect(variacionDe(d('0'), d('0')).porcentaje).toBeNull();
  });

  it('anterior negativo: el % va sobre el valor absoluto (A2)', () => {
    // De −100 a 50 es una mejora: +150 %, no −150 %.
    expect(variacionDe(d('50'), d('-100')).porcentaje?.toFixed(2)).toBe(
      '150.00',
    );
    // De −100 a −150 es un empeoramiento: −50 %.
    expect(variacionDe(d('-150'), d('-100')).porcentaje?.toFixed(2)).toBe(
      '-50.00',
    );
  });

  it('redondea a 2 decimales', () => {
    expect(variacionDe(d('2'), d('3')).porcentaje?.toFixed(2)).toBe('-33.33');
  });
});

describe('meses', () => {
  it('sumarMeses cruza el año', () => {
    expect(sumarMeses('2026-11', 2)).toBe('2027-01');
    expect(sumarMeses('2026-01', -1)).toBe('2025-12');
    expect(sumarMeses('2026-06', 0)).toBe('2026-06');
  });

  it('mesesDe incluye ambos extremos', () => {
    expect(mesesDe('2026-11', '2027-01')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
    ]);
    expect(mesesDe('2026-12', '2026-12')).toEqual(['2026-12']);
  });
});

describe('régimen del historial', () => {
  const historial: RegimenDelHistorial[] = [
    {
      fechaDesde: '2026-09-01',
      codigo: 'SIMPLIFICADO',
      nombre: 'Simplificado',
    },
    { fechaDesde: '2026-11-01', codigo: 'GENERAL', nombre: 'General' },
  ];

  it('el régimen de cada mes es el último que rige', () => {
    expect(regimenDelMes(historial, '2026-09')?.codigo).toBe('SIMPLIFICADO');
    expect(regimenDelMes(historial, '2026-10')?.codigo).toBe('SIMPLIFICADO');
    expect(regimenDelMes(historial, '2026-11')?.codigo).toBe('GENERAL');
    expect(regimenDelMes(historial, '2026-12')?.codigo).toBe('GENERAL');
    expect(regimenDelMes(historial, '2026-08')).toBeNull();
  });

  it('solo el mes del cambio se marca, no el de fecha_inicio', () => {
    const marcas = mesesDe('2026-09', '2026-12').map((m) =>
      huboCambioDeRegimen(historial, m, '2026-09'),
    );
    expect(marcas).toEqual([false, false, true, false]);
  });

  it('dos cambios se marcan los dos; ninguno no marca nada', () => {
    const dos = [
      ...historial,
      {
        fechaDesde: '2026-12-01',
        codigo: 'SIMPLIFICADO',
        nombre: 'Simplificado',
      },
    ] as RegimenDelHistorial[];
    expect(huboCambioDeRegimen(dos, '2026-11', '2026-09')).toBe(true);
    expect(huboCambioDeRegimen(dos, '2026-12', '2026-09')).toBe(true);
    expect(huboCambioDeRegimen([historial[0]], '2026-10', '2026-09')).toBe(
      false,
    );
  });

  it('un cambio en el primer mes de la ventana también se marca', () => {
    expect(huboCambioDeRegimen(historial, '2026-11', '2026-09')).toBe(true);
  });
});

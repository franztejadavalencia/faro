import { mesActualEnLaPaz, mesesDeInicio } from './meses-inicio.util';

describe('mesesDeInicio', () => {
  it('son 13 meses, del actual hacia atrás, siempre el día 1', () => {
    const meses = mesesDeInicio(new Date('2026-12-08T15:00:00Z'));
    expect(meses.length).toBe(13);
    expect(meses[0].valor).toBe('2026-12-01');
    expect(meses[12].valor).toBe('2025-12-01');
    for (const m of meses) expect(m.valor).toMatch(/^\d{4}-\d{2}-01$/);
  });

  it('cruza el cambio de año sin saltarse ni repetir un mes', () => {
    const valores = mesesDeInicio(new Date('2026-02-10T15:00:00Z')).map(
      (m) => m.valor,
    );
    expect(valores.slice(0, 3)).toEqual([
      '2026-02-01',
      '2026-01-01',
      '2025-12-01',
    ]);
    expect(valores[12]).toBe('2025-02-01');
    expect(new Set(valores).size).toBe(13);
  });

  it('usa el día de hoy en La Paz, no el del equipo: 02:00 UTC del día 1 todavía es el mes anterior', () => {
    expect(mesActualEnLaPaz(new Date('2026-12-01T02:00:00Z'))).toEqual({
      anio: 2026,
      mes: 11,
    });
    expect(mesActualEnLaPaz(new Date('2026-12-01T04:00:00Z'))).toEqual({
      anio: 2026,
      mes: 12,
    });
    expect(mesesDeInicio(new Date('2026-12-01T02:00:00Z'))[0].valor).toBe(
      '2026-11-01',
    );
  });

  it('el borde de año en La Paz: 01-01 03:59 UTC aún es diciembre del año anterior', () => {
    expect(mesActualEnLaPaz(new Date('2027-01-01T03:59:00Z'))).toEqual({
      anio: 2026,
      mes: 12,
    });
    expect(mesActualEnLaPaz(new Date('2027-01-01T04:00:00Z'))).toEqual({
      anio: 2027,
      mes: 1,
    });
  });

  it('las etiquetas están en español y con la inicial en mayúscula', () => {
    const [primero] = mesesDeInicio(new Date('2026-12-08T15:00:00Z'));
    expect(primero.etiqueta).toBe('Diciembre de 2026');
  });
});

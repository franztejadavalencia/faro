import { rangoDeHoy, rangoDelAnio, rangoDelMes } from './rango-fechas.util';

describe('rango-fechas.util', () => {
  it('«Hoy», «Este mes» y «Este año» toman el día de La Paz, no el del equipo', () => {
    // 01:30 UTC del 1 de enero es todavía el 31 de diciembre en La Paz.
    const ahora = new Date('2027-01-01T01:30:00Z');
    expect(rangoDeHoy(ahora)).toEqual({
      desde: '2026-12-31',
      hasta: '2026-12-31',
    });
    expect(rangoDelMes(ahora)).toEqual({
      desde: '2026-12-01',
      hasta: '2026-12-31',
    });
    expect(rangoDelAnio(ahora)).toEqual({
      desde: '2026-01-01',
      hasta: '2026-12-31',
    });
  });

  it('el mes va del día 1 a hoy y el año, del 1 de enero a hoy', () => {
    const ahora = new Date('2026-12-09T15:00:00Z');
    expect(rangoDelMes(ahora)).toEqual({
      desde: '2026-12-01',
      hasta: '2026-12-09',
    });
    expect(rangoDelAnio(ahora)).toEqual({
      desde: '2026-01-01',
      hasta: '2026-12-09',
    });
  });
});

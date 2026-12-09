import { hoyEnNegocio } from './fecha-negocio.util';

describe('hoyEnNegocio', () => {
  it('toma el día de La Paz (UTC-4), no el del equipo', () => {
    // 01:30 UTC del 9 es todavía el 8 en La Paz.
    expect(hoyEnNegocio(new Date('2026-12-09T01:30:00Z'))).toBe('2026-12-08');
    expect(hoyEnNegocio(new Date('2026-12-09T05:00:00Z'))).toBe('2026-12-09');
  });
});

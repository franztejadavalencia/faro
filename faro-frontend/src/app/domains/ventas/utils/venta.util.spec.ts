import { nombreDeTipoVenta, rangoDeHoy, rangoDelMes } from './venta.util';

describe('venta.util', () => {
  it('nombra el tipo de venta', () => {
    expect(nombreDeTipoVenta('POS')).toBe('Punto de venta');
    expect(nombreDeTipoVenta('RESUMEN')).toBe('Resumida');
  });

  it('«Hoy» y «Este mes» toman el día de La Paz, no el del equipo', () => {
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
  });

  it('el mes va del día 1 a hoy', () => {
    expect(rangoDelMes(new Date('2026-12-09T15:00:00Z'))).toEqual({
      desde: '2026-12-01',
      hasta: '2026-12-09',
    });
  });
});

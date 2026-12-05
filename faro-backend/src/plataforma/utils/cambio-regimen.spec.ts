import { RelojFijo } from '@common/reloj/reloj-fijo';
import { errorDeCambioRegimen, ReglasCambioRegimen } from './cambio-regimen';

describe('errorDeCambioRegimen', () => {
  const reglas = (
    extra: Partial<ReglasCambioRegimen> = {},
  ): ReglasCambioRegimen => ({
    hoy: new RelojFijo('2026-11-15').hoy(),
    ultimoCerrado: null,
    ultimaFechaDesde: '2026-06-01',
    regimenActual: 'GENERAL',
    regimenNuevo: 'SIMPLIFICADO',
    ...extra,
  });

  it('acepta el día 1 del mes actual, de un mes abierto y posterior al último cambio', () => {
    expect(errorDeCambioRegimen('2026-11-01', reglas())).toBeNull();
  });

  it('acepta un mes pasado abierto (respuesta 5 de D2)', () => {
    expect(errorDeCambioRegimen('2026-09-01', reglas())).toBeNull();
  });

  it.each(['2026-11-15', '2026-02-30', '01/11/2026', '', null])(
    'rechaza una fecha que no es un día 1 válido: %p',
    (fecha) => {
      expect(errorDeCambioRegimen(fecha, reglas())).not.toBeNull();
    },
  );

  it('rechaza un mes posterior al actual', () => {
    expect(errorDeCambioRegimen('2026-12-01', reglas())).toMatch(
      /posterior al actual/,
    );
  });

  it('rechaza un mes cerrado o anterior al último cerrado', () => {
    const cerrado = reglas({ ultimoCerrado: { anio: 2026, mes: 9 } });
    expect(errorDeCambioRegimen('2026-09-01', cerrado)).toMatch(/cerrado/);
    expect(errorDeCambioRegimen('2026-08-01', cerrado)).toMatch(/cerrado/);
    expect(errorDeCambioRegimen('2026-10-01', cerrado)).toBeNull();
  });

  it('no pisa el historial: debe ser posterior al último cambio', () => {
    expect(errorDeCambioRegimen('2026-06-01', reglas())).toMatch(
      /Ya hay un cambio/,
    );
    expect(errorDeCambioRegimen('2026-05-01', reglas())).toMatch(
      /Ya hay un cambio/,
    );
  });

  it('rechaza el régimen que ya rige', () => {
    expect(
      errorDeCambioRegimen('2026-11-01', reglas({ regimenNuevo: 'GENERAL' })),
    ).toBe('El negocio ya está en ese régimen.');
  });
});

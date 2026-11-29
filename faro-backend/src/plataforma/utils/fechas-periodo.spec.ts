import { RelojFijo } from '@common/reloj/reloj-fijo';
import {
  errorDeFechaDocumento,
  errorDeFechaInicio,
  esFechaValida,
  mesDe,
  primerDiaDelMes,
  ReglasFechaDocumento,
} from './fechas-periodo';

describe('fechas-periodo', () => {
  const reglas = (
    hoy: string,
    extra: Partial<ReglasFechaDocumento> = {},
  ): ReglasFechaDocumento => ({
    hoy: new RelojFijo(hoy).hoy(),
    fechaInicio: '2026-01-01',
    ultimoCerrado: null,
    ...extra,
  });

  describe('esFechaValida', () => {
    it.each(['2026-02-28', '2028-02-29', '2026-12-31'])('%s es válida', (f) =>
      expect(esFechaValida(f)).toBe(true),
    );
    it.each([
      '2026-02-30',
      '2026-02-29',
      '2026-13-01',
      '15/10/2026',
      '2026-1-5',
      '',
      null,
      20260101,
    ])('%p no es válida', (f) => expect(esFechaValida(f)).toBe(false));
  });

  it('mesDe y primerDiaDelMes', () => {
    expect(mesDe('2026-03-31')).toEqual({ anio: 2026, mes: 3 });
    expect(primerDiaDelMes('2026-03-31')).toBe('2026-03-01');
  });

  describe('errorDeFechaDocumento con RelojFijo', () => {
    it('hoy se acepta y mañana no', () => {
      expect(errorDeFechaDocumento('2026-05-15', reglas('2026-05-15'))).toBe(
        null,
      );
      expect(errorDeFechaDocumento('2026-05-16', reglas('2026-05-15'))).toBe(
        'La fecha 16/05/2026 es posterior a hoy (15/05/2026).',
      );
    });

    it('cruza el fin de año: el 01/01 es futuro el 31/12', () => {
      const r = reglas('2026-12-31');
      expect(errorDeFechaDocumento('2026-12-31', r)).toBeNull();
      expect(errorDeFechaDocumento('2027-01-01', r)).toMatch(/posterior a hoy/);
    });

    it('a las 21:00 de La Paz (01:00 UTC del día siguiente) hoy sigue siendo el día de La Paz', () => {
      const reloj = new RelojFijo(new Date('2026-05-16T01:00:00Z'));
      const r = reglas('2026-05-15', { hoy: reloj.hoy() });
      expect(r.hoy).toBe('2026-05-15');
      expect(errorDeFechaDocumento('2026-05-16', r)).toMatch(/posterior a hoy/);
    });

    it('fecha_inicio es el piso: el día anterior se rechaza', () => {
      const r = reglas('2026-05-15', { fechaInicio: '2026-02-01' });
      expect(errorDeFechaDocumento('2026-02-01', r)).toBeNull();
      expect(errorDeFechaDocumento('2026-01-31', r)).toBe(
        'La fecha 31/01/2026 es anterior al inicio del negocio en FARO (01/02/2026).',
      );
    });

    it('un mes igual o anterior al último cerrado se rechaza, aunque no tenga periodo', () => {
      const r = reglas('2026-05-15', { ultimoCerrado: { anio: 2026, mes: 3 } });
      expect(errorDeFechaDocumento('2026-03-31', r)).toMatch(
        /El mes 03\/2026 está cerrado/,
      );
      // Febrero nunca tuvo documentos (sin fila), pero queda detrás de marzo.
      expect(errorDeFechaDocumento('2026-02-10', r)).toMatch(
        /El mes 02\/2026 está cerrado \(el último mes cerrado es 03\/2026\)/,
      );
      expect(errorDeFechaDocumento('2026-04-01', r)).toBeNull();
    });

    it('el último cerrado de diciembre bloquea el año anterior entero', () => {
      const r = reglas('2026-05-15', {
        fechaInicio: '2025-06-01',
        ultimoCerrado: { anio: 2025, mes: 12 },
      });
      expect(errorDeFechaDocumento('2025-12-31', r)).toMatch(/cerrado/);
      expect(errorDeFechaDocumento('2026-01-01', r)).toBeNull();
    });

    it.each(['2026-02-30', '15/05/2026', undefined])(
      'rechaza el formato %p',
      (f) =>
        expect(errorDeFechaDocumento(f, reglas('2026-05-15'))).toMatch(
          /formato AAAA-MM-DD/,
        ),
    );

    it('el orden de las reglas: futuro antes que antes-del-inicio', () => {
      const r = reglas('2026-05-15', { fechaInicio: '2026-06-01' });
      expect(errorDeFechaDocumento('2026-05-20', r)).toMatch(/posterior a hoy/);
    });
  });

  describe('errorDeFechaInicio', () => {
    const hoy = new RelojFijo('2026-05-15').hoy();

    it.each(['2026-05-01', '2025-05-01', '2025-12-01'])('acepta %s', (f) =>
      expect(errorDeFechaInicio(f, hoy)).toBeNull(),
    );

    it('rechaza 13 meses atrás', () =>
      expect(errorDeFechaInicio('2025-04-01', hoy)).toMatch(/12 meses/));

    it('rechaza el mes siguiente', () =>
      expect(errorDeFechaInicio('2026-06-01', hoy)).toMatch(/posterior/));

    it('rechaza un día distinto de 1', () =>
      expect(errorDeFechaInicio('2026-05-02', hoy)).toMatch(/día 1/));

    it('rechaza un formato inválido', () =>
      expect(errorDeFechaInicio('2026-02-30', hoy)).toMatch(/formato/));
  });
});

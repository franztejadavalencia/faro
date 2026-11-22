import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';

import { FormatoFechaPipe } from './formato-fecha.pipe';

describe('FormatoFechaPipe', () => {
  const pipe = new FormatoFechaPipe();

  beforeAll(() => registerLocaleData(localeEs));

  it('una fecha AAAA-MM-DD no se corre de día', () => {
    expect(pipe.transform('2026-11-22')).toBe('22/11/2026');
  });

  it('un timestamp en UTC se muestra en el día y la hora de La Paz', () => {
    // 02:30 UTC del 23 son las 22:30 del 22 en La Paz (-04:00).
    expect(pipe.transform('2026-11-23T02:30:00Z')).toBe('22/11/2026');
    expect(pipe.transform('2026-11-23T02:30:00Z', 'dd/MM/yyyy HH:mm')).toBe(
      '22/11/2026 22:30',
    );
  });

  it('nombres de mes en español', () => {
    expect(pipe.transform('2026-03-05', "d 'de' MMMM 'de' yyyy")).toBe(
      '5 de marzo de 2026',
    );
  });

  it('sin valor muestra una raya', () => {
    expect(pipe.transform(null)).toBe('—');
    expect(pipe.transform(undefined)).toBe('—');
    expect(pipe.transform('')).toBe('—');
  });
});

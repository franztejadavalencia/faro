import { exigirDesarrollo } from './dueno-dev.seed';

describe('exigirDesarrollo', () => {
  it('deja pasar solo development', () => {
    expect(() => exigirDesarrollo('development')).not.toThrow();
  });

  it.each(['production', 'test', '', undefined])('rechaza %p', (entorno) => {
    expect(() => exigirDesarrollo(entorno)).toThrow(/solo corre con/);
  });
});

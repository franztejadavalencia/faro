import { MEDIOS_PAGO, nombreDeMedioPago } from './medio-pago.util';

describe('medio-pago.util', () => {
  it('nombra el medio de pago', () => {
    expect(nombreDeMedioPago('EFECTIVO')).toBe('Efectivo');
    expect(nombreDeMedioPago('BANCO')).toBe('Banco');
  });

  it('ofrece los dos medios del backend', () => {
    expect(MEDIOS_PAGO.map((m) => m.codigo)).toEqual(['EFECTIVO', 'BANCO']);
  });
});

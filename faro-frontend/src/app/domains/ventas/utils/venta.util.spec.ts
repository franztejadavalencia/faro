import { nombreDeTipoVenta } from './venta.util';

describe('venta.util', () => {
  it('nombra el tipo de venta', () => {
    expect(nombreDeTipoVenta('POS')).toBe('Punto de venta');
    expect(nombreDeTipoVenta('RESUMEN')).toBe('Resumida');
  });
});

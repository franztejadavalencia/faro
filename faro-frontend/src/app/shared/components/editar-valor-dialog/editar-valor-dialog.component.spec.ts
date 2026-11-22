import { FormControl } from '@angular/forms';

import { numeroTexto } from './editar-valor-dialog.component';

describe('editar-valor-dialog: numeroTexto (respuesta 12 de F3)', () => {
  const error = (valor: string, decimales = 2, mayorACero = false) =>
    new FormControl(valor, numeroTexto(decimales, mayorACero)).errors;

  it('acepta enteros y decimales con punto o coma hasta el tope', () => {
    expect(error('12')).toBeNull();
    expect(error('12.5')).toBeNull();
    expect(error('12,50')).toBeNull();
    expect(error('3.4567', 4)).toBeNull();
  });

  it('rechaza más decimales, signo, exponente y texto', () => {
    expect(error('12.505')).toEqual({ numero: { decimales: 2 } });
    expect(error('-1')).not.toBeNull();
    expect(error('1e5')).not.toBeNull();
    expect(error('abc')).not.toBeNull();
    expect(error('1.5', 0)).not.toBeNull();
  });

  it('con mayorACero el cero no vale', () => {
    expect(error('0.00', 2, true)).toEqual({ mayorACero: true });
    expect(error('0.01', 2, true)).toBeNull();
  });

  it('vacío lo deja a Validators.required', () => {
    expect(error('')).toBeNull();
  });
});

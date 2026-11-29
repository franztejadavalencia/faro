import { FormControl } from '@angular/forms';

import { fijarUnicaOpcion } from './auto-seleccionar.util';

describe('fijarUnicaOpcion (SPEC-24)', () => {
  const getId = (o: { id: number }) => o.id;

  it('una opción y control vacío → la fija', () => {
    const control = new FormControl<number | null>(null);
    const lista = [{ id: 7 }];
    expect(fijarUnicaOpcion(control, lista, getId)).toBe(lista);
    expect(control.value).toBe(7);
  });

  it('una opción y control con valor → no lo toca', () => {
    const control = new FormControl<number | null>(3);
    fijarUnicaOpcion(control, [{ id: 7 }], getId);
    expect(control.value).toBe(3);
  });

  it('cero o varias opciones → no toca', () => {
    const control = new FormControl<number | null>(null);
    fijarUnicaOpcion(control, [], getId);
    expect(control.value).toBeNull();
    fijarUnicaOpcion(control, [{ id: 1 }, { id: 2 }], getId);
    expect(control.value).toBeNull();
  });

  it('el control sigue pristine', () => {
    const control = new FormControl<number | null>(null);
    fijarUnicaOpcion(control, [{ id: 7 }], getId);
    expect(control.pristine).toBeTrue();
  });
});

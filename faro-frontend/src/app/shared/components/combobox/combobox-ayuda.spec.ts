import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';

import { ComboboxComponent } from './combobox.component';

/**
 * De `combobox-imagenes.spec.ts` de SIAP-Dev: FARO no porta el selector con imágenes (respuesta 3 de
 * F3) y queda el caso de la ayuda bajo el campo.
 */
interface Tipo {
  id: number;
  codigo: string;
}

const TIPOS: Tipo[] = [
  { id: 1, codigo: 'R' },
  { id: 2, codigo: 'S' },
  { id: 3, codigo: 'T' },
];

@Component({
  imports: [ComboboxComponent],
  template: `
    <app-combobox
      label="Con ayuda"
      [options]="tipos"
      [displayWith]="display"
      hint="Una ayuda larga"
    />
    <app-combobox
      label="Con ayuda, fija"
      [options]="tipos"
      [displayWith]="display"
      hint="Una ayuda larga"
      subscriptSizing="fixed"
    />
    <app-combobox label="Sin ayuda" [options]="tipos" [displayWith]="display" />
  `,
})
class AnfitrionAyudaComponent {
  tipos = TIPOS;
  display = (t: Tipo) => t.codigo;
}

describe('Combobox con ayuda (SPEC-38 R9)', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({ providers: [provideSinAnimaciones()] }),
  );

  it('con hint el espacio de la ayuda es dinámico; un valor pasado gana; sin hint, fijo', async () => {
    const fixture = TestBed.createComponent(AnfitrionAyudaComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const dinamicos = Array.from(
      fixture.nativeElement.querySelectorAll(
        '.mat-mdc-form-field-subscript-wrapper',
      ) as NodeListOf<HTMLElement>,
    ).map((e) =>
      e.classList.contains('mat-mdc-form-field-subscript-dynamic-size'),
    );
    expect(dinamicos).toEqual([true, false, false]);
  });
});

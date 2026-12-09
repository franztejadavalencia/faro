import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import {
  CerrarMesData,
  CerrarMesDialogComponent,
} from './cerrar-mes-dialog.component';

describe('CerrarMesDialogComponent', () => {
  let cerrar: jasmine.Spy;

  function crear(datos: Partial<CerrarMesData> = {}) {
    cerrar = jasmine.createSpy('close');
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            mes: '2026-11',
            etiqueta: 'Noviembre de 2026',
            criterio: 'Según las ventas',
            puedeVerCuadre: true,
            ...datos,
          } satisfies CerrarMesData,
        },
        { provide: MatDialogRef, useValue: { close: cerrar } },
      ],
    });
    const f = TestBed.createComponent(CerrarMesDialogComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const boton = (f: ComponentFixture<unknown>, texto: string) =>
    Array.from(el(f).querySelectorAll('button')).find((b) =>
      b.textContent?.includes(texto),
    ) as HTMLButtonElement;

  it('explica qué pasa al cerrar, con el nombre del mes', () => {
    const f = crear();
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('Cerrar Noviembre de 2026');
    expect(texto).toContain('no se podrán registrar ni anular documentos');
    expect(texto).toContain('la contabilidad cuadre');
    expect(texto).toContain('Solo se puede reabrir el último mes cerrado');
  });

  it('muestra el criterio vigente solo si se conoce', () => {
    expect(el(crear()).textContent).toContain('Según las ventas');
    TestBed.resetTestingModule();
    expect(el(crear({ criterio: null })).textContent).not.toContain(
      'criterio vigente',
    );
  });

  it('el enlace al cuadre del mes solo existe con permiso y cierra el diálogo sin aceptar', () => {
    const f = crear();
    const enlace = el(f).querySelector('a') as HTMLAnchorElement;
    expect(enlace.getAttribute('href')).toBe(
      '/contabilidad/cuadre?mes=2026-11',
    );
    enlace.click();
    expect(cerrar).toHaveBeenCalledWith(false);
    TestBed.resetTestingModule();
    const sin = crear({ puedeVerCuadre: false });
    expect(el(sin).querySelector('a')).toBeNull();
  });

  it('«Cerrar el mes» acepta y «Cancelar» no', () => {
    const f = crear();
    boton(f, 'Cancelar').click();
    expect(cerrar).toHaveBeenCalledWith(false);
    boton(f, 'Cerrar el mes').click();
    expect(cerrar).toHaveBeenCalledWith(true);
  });
});

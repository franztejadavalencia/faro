import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { AvisoService } from '@services/sistema/aviso.service';
import { Linea } from '../models/linea.model';
import { LineaService } from '../services/linea.service';
import {
  LineaFormData,
  LineaFormDialogComponent,
} from './linea-form-dialog.component';
import { DesactivarLineaDialogComponent } from './desactivar-linea-dialog.component';

const L: Linea = { idLinea: 1, nombre: 'Lácteos', activa: true };

describe('LineaFormDialogComponent', () => {
  let crearSpy: jasmine.Spy;
  let renombrar: jasmine.Spy;
  let cerrar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function montar(data: LineaFormData) {
    crearSpy = jasmine.createSpy('crear').and.returnValue(of(L));
    renombrar = jasmine.createSpy('renombrar').and.returnValue(of(L));
    cerrar = jasmine.createSpy('close');
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: LineaService, useValue: { crear: crearSpy, renombrar } },
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: cerrar } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(LineaFormDialogComponent);
    f.detectChanges();
    return f.componentInstance as unknown as {
      form: { controls: { nombre: { setValue(v: string): void } } };
      guardar(): Promise<void>;
    };
  }

  it('crea con el nombre recortado', async () => {
    const c = montar({});
    c.form.controls.nombre.setValue('  Lácteos ');
    await c.guardar();
    expect(crearSpy).toHaveBeenCalledOnceWith('Lácteos');
    expect(cerrar).toHaveBeenCalledWith(L);
  });

  it('renombra una existente', async () => {
    const c = montar({ linea: L });
    c.form.controls.nombre.setValue('Quesos');
    await c.guardar();
    expect(renombrar).toHaveBeenCalledOnceWith(1, 'Quesos');
  });

  it('no envía un nombre vacío', async () => {
    const c = montar({});
    c.form.controls.nombre.setValue('  ');
    await c.guardar();
    expect(crearSpy).not.toHaveBeenCalled();
    expect(aviso.error).toHaveBeenCalled();
  });

  it('el 409 deja el diálogo abierto con el texto del backend en el aviso', async () => {
    const c = montar({});
    crearSpy.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );
    c.form.controls.nombre.setValue('Lácteos');
    await c.guardar();
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(cerrar).not.toHaveBeenCalled();
  });
});

describe('DesactivarLineaDialogComponent', () => {
  let cerrar: jasmine.Spy;
  function montar() {
    cerrar = jasmine.createSpy('close');
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        { provide: MAT_DIALOG_DATA, useValue: { linea: L } },
        { provide: MatDialogRef, useValue: { close: cerrar } },
      ],
    });
    const f = TestBed.createComponent(DesactivarLineaDialogComponent);
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  }
  const boton = (el: HTMLElement, texto: string) =>
    Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes(texto),
    )!;

  it('explica el porcentaje de prorrateo y enlaza a «Mi negocio»', () => {
    const el = montar();
    expect(el.textContent).toContain('dejan de sumar 100');
    expect(
      el.querySelector('a[href="/configuracion/negocio"]')?.textContent,
    ).toContain('Mi negocio');
  });

  it('solo «Desactivar» cierra con true; Cancelar y el enlace cierran con false', () => {
    const el = montar();
    boton(el, 'Desactivar').click();
    expect(cerrar).toHaveBeenCalledWith(true);
    boton(el, 'Cancelar').click();
    expect(cerrar).toHaveBeenCalledWith(false);
    (el.querySelector('a') as HTMLAnchorElement).click();
    expect(cerrar.calls.mostRecent().args[0]).toBeFalse();
  });
});

import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { AvisoService } from '@services/sistema/aviso.service';
import { Rol } from '../models/rol.model';
import { RolService } from '../services/rol.service';
import { RolFormDialogComponent } from './rol-form-dialog.component';

describe('RolFormDialogComponent', () => {
  let crear: jasmine.Spy;
  let actualizar: jasmine.Spy;
  let close: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;
  const CAJERO: Rol = {
    idRolUsuario: 20,
    nombre: 'Cajero',
    descripcion: 'Caja',
    esFijo: false,
  };

  function montar(rol?: Rol) {
    crear = jasmine.createSpy('crear').and.returnValue(of(CAJERO));
    actualizar = jasmine.createSpy('actualizar').and.returnValue(of(CAJERO));
    close = jasmine.createSpy('close');
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: RolService, useValue: { crear, actualizar } },
        { provide: MatDialogRef, useValue: { close } },
        { provide: MAT_DIALOG_DATA, useValue: { rol } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(RolFormDialogComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;
  const escribir = (
    f: ReturnType<typeof montar>,
    selector: string,
    texto: string,
  ) => {
    const c = el(f).querySelector(selector) as HTMLInputElement;
    c.value = texto;
    c.dispatchEvent(new Event('input'));
  };
  const enviar = async (f: ReturnType<typeof montar>) => {
    el(f).querySelector('form')?.dispatchEvent(new Event('submit'));
    await f.whenStable();
  };

  it('crea un rol con nombre recortado y sin descripción vacía', async () => {
    const f = montar();
    escribir(f, 'input', '  Cajero ');
    await enviar(f);
    expect(crear).toHaveBeenCalledOnceWith({ nombre: 'Cajero' });
    expect(close).toHaveBeenCalledOnceWith(CAJERO);
    expect(el(f).textContent).toContain('nace sin permisos');
  });

  it('sin nombre no llama a la API', async () => {
    const f = montar();
    await enviar(f);
    expect(crear).not.toHaveBeenCalled();
    expect(aviso.error).toHaveBeenCalled();
  });

  it('edita con los valores actuales y manda nombre y descripción', async () => {
    const f = montar(CAJERO);
    escribir(f, 'textarea', 'Atiende la caja');
    await enviar(f);
    expect(actualizar).toHaveBeenCalledOnceWith(20, {
      nombre: 'Cajero',
      descripcion: 'Atiende la caja',
    });
    expect(crear).not.toHaveBeenCalled();
  });

  it('un nombre repetido (409) se avisa y el diálogo sigue abierto', async () => {
    const f = montar();
    const error = new HttpErrorResponse({ status: 409 });
    crear.and.returnValue(throwError(() => error));
    escribir(f, 'input', 'Cajero');
    await enviar(f);
    expect(aviso.errorApi).toHaveBeenCalledOnceWith(
      error,
      'No se pudo crear el rol',
    );
    expect(close).not.toHaveBeenCalled();
  });
});

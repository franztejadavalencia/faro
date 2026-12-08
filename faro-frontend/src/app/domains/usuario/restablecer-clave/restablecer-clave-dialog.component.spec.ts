import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { usuarioDePrueba } from '../../../../testing/usuario-prueba';
import { AvisoService } from '@services/sistema/aviso.service';
import { UsuarioService } from '../services/usuario.service';
import { RestablecerClaveDialogComponent } from './restablecer-clave-dialog.component';

describe('RestablecerClaveDialogComponent', () => {
  let restablecerClave: jasmine.Spy;
  let close: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear() {
    restablecerClave = jasmine
      .createSpy('restablecerClave')
      .and.returnValue(of(undefined));
    close = jasmine.createSpy('close');
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: UsuarioService, useValue: { restablecerClave } },
        { provide: MatDialogRef, useValue: { close } },
        { provide: MAT_DIALOG_DATA, useValue: { usuario: usuarioDePrueba() } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const fixture = TestBed.createComponent(RestablecerClaveDialogComponent);
    fixture.detectChanges();
    return fixture;
  }
  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;
  const escribir = (f: ReturnType<typeof crear>, texto: string) => {
    const campo = el(f).querySelector('input') as HTMLInputElement;
    campo.value = texto;
    campo.dispatchEvent(new Event('input'));
  };
  const restablecer = async (f: ReturnType<typeof crear>) => {
    (
      Array.from(el(f).querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Restablecer'),
      ) as HTMLButtonElement
    ).click();
    await f.whenStable();
  };

  it('avisa a quién se le cierran las sesiones', () => {
    const f = crear();
    expect(el(f).textContent).toContain('Rosa Quispe');
    expect(el(f).textContent).toContain('cambiar');
  });

  it('con una clave corta no llama a la API', async () => {
    const f = crear();
    escribir(f, 'corta');
    await restablecer(f);
    expect(restablecerClave).not.toHaveBeenCalled();
    expect(aviso.error).toHaveBeenCalled();
  });

  it('restablece, avisa sin mostrar la clave y cierra', async () => {
    const f = crear();
    escribir(f, 'Nueva12345');
    await restablecer(f);
    expect(restablecerClave).toHaveBeenCalledOnceWith(2, 'Nueva12345');
    expect(close).toHaveBeenCalledOnceWith(true);
    expect(JSON.stringify(aviso.exito.calls.allArgs())).not.toContain(
      'Nueva12345',
    );
  });

  it('un error del backend lo avisa y no cierra', async () => {
    const f = crear();
    const error = new HttpErrorResponse({ status: 403 });
    restablecerClave.and.returnValue(throwError(() => error));
    escribir(f, 'Nueva12345');
    await restablecer(f);
    expect(aviso.errorApi).toHaveBeenCalledOnceWith(
      error,
      'No se pudo restablecer la clave',
    );
    expect(close).not.toHaveBeenCalled();
  });
});

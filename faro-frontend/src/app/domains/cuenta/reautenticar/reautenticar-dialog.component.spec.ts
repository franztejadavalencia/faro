import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { AvisoService } from '@services/sistema/aviso.service';
import { ReautenticarDialogComponent } from './reautenticar-dialog.component';

describe('ReautenticarDialogComponent', () => {
  let ejecutar: jasmine.Spy;
  let close: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(peligro = false) {
    ejecutar = jasmine.createSpy('ejecutar').and.returnValue(of('listo'));
    close = jasmine.createSpy('close');
    aviso = jasmine.createSpyObj('AvisoService', ['error', 'errorApi']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: MatDialogRef, useValue: { close } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            titulo: 'Desactivar',
            advertencia: 'Cuidado',
            textoAceptar: 'Desactivar',
            peligro,
            ejecutar,
          },
        },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(ReautenticarDialogComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;
  const llenar = (
    f: ReturnType<typeof crear>,
    clave: string,
    codigo: string,
  ) => {
    const [c, k] = Array.from(
      el(f).querySelectorAll('input'),
    ) as HTMLInputElement[];
    c.value = clave;
    c.dispatchEvent(new Event('input'));
    k.value = codigo;
    k.dispatchEvent(new Event('input'));
  };
  const enviar = async (f: ReturnType<typeof crear>) => {
    el(f).querySelector('form')?.dispatchEvent(new Event('submit'));
    await f.whenStable();
  };

  it('muestra el título y la advertencia, y pide contraseña y código', () => {
    const f = crear();
    expect(el(f).textContent).toContain('Desactivar');
    expect(el(f).textContent).toContain('Cuidado');
    const [clave, codigo] = Array.from(
      el(f).querySelectorAll('input'),
    ) as HTMLInputElement[];
    expect(clave.type).toBe('password');
    expect(codigo.getAttribute('autocomplete')).toBe('one-time-code');
  });

  it('sin los dos datos no llama a la API', async () => {
    const f = crear();
    llenar(f, 'Clave1234', '');
    await enviar(f);
    expect(ejecutar).not.toHaveBeenCalled();
    expect(aviso.error).toHaveBeenCalled();
  });

  it('ejecuta con la clave y el código sin espacios y cierra con el valor', async () => {
    const f = crear();
    llenar(f, 'Clave1234', ' 123 456 ');
    await enviar(f);
    expect(ejecutar).toHaveBeenCalledOnceWith('Clave1234', '123456');
    expect(close).toHaveBeenCalledOnceWith({ valor: 'listo' });
  });

  it('un 400 se avisa con el texto del backend, vacía el código y no cierra', async () => {
    const f = crear();
    const error = new HttpErrorResponse({ status: 400 });
    ejecutar.and.returnValue(throwError(() => error));
    llenar(f, 'Clave1234', '000000');
    await enviar(f);
    expect(aviso.errorApi).toHaveBeenCalledOnceWith(
      error,
      'No se pudo confirmar',
    );
    const [, codigo] = Array.from(
      el(f).querySelectorAll('input'),
    ) as HTMLInputElement[];
    expect(codigo.value).toBe('');
    expect(close).not.toHaveBeenCalled();
  });

  it('una acción de peligro pinta el botón con la clase de peligro', () => {
    const f = crear(true);
    const boton = el(f).querySelector(
      'button[type=submit]',
    ) as HTMLButtonElement;
    expect(boton.classList).toContain('boton-form-peligro');
  });
});

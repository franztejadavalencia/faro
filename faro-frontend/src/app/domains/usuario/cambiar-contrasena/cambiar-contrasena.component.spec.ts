import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { respuestaSesion } from '../../../../testing/sesion-prueba';
import { AuthService } from '@services/auth/auth.service';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import {
  AVISO_CLAVES_NO_COINCIDEN,
  CambiarContrasenaComponent,
} from './cambiar-contrasena.component';

describe('CambiarContrasenaComponent', () => {
  let cambiarClave: jasmine.Spy;
  let navigate: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(forzado = false) {
    cambiarClave = jasmine.createSpy('cambiarClave');
    navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: AuthService, useValue: { cambiarClave } },
        {
          provide: SessionService,
          useValue: { debeCambiarClave: signal(forzado) },
        },
        { provide: AvisoService, useValue: aviso },
        { provide: Router, useValue: { navigate } },
      ],
    });
    const fixture = TestBed.createComponent(CambiarContrasenaComponent);
    fixture.detectChanges();
    return fixture;
  }

  async function enviar(
    fixture: ReturnType<typeof crear>,
    [actual, nueva, confirmacion]: [string, string, string],
  ) {
    const el = fixture.nativeElement as HTMLElement;
    [actual, nueva, confirmacion].forEach((valor, i) => {
      const campo = el.querySelectorAll('input')[i];
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
    });
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    await fixture.whenStable();
  }

  it('con clave temporal lo explica', () => {
    const el = crear(true).nativeElement as HTMLElement;
    expect(el.textContent).toContain('Su contraseña es temporal');
  });

  it('con un cambio voluntario no habla de clave temporal', () => {
    const el = crear(false).nativeElement as HTMLElement;
    expect(el.textContent).not.toContain('Su contraseña es temporal');
  });

  it('no envía una clave de menos de 8 caracteres', async () => {
    const fixture = crear();
    await enviar(fixture, ['vieja123', 'corta', 'corta']);
    expect(cambiarClave).not.toHaveBeenCalled();
    expect(aviso.error).toHaveBeenCalled();
  });

  it('no envía si la confirmación no coincide', async () => {
    const fixture = crear();
    await enviar(fixture, ['vieja123', 'nueva12345', 'otra123456']);
    expect(cambiarClave).not.toHaveBeenCalled();
    // Aviso propio, no el de «campos requeridos» (R1).
    expect(aviso.error).toHaveBeenCalledOnceWith(AVISO_CLAVES_NO_COINCIDEN);
  });

  it('dibuja «Las contraseñas no coinciden» en el campo de confirmación (R1)', async () => {
    const fixture = crear();
    await enviar(fixture, ['vieja123', 'nueva12345', 'otra123456']);
    fixture.detectChanges();
    const errores = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('mat-error'),
    ).map((e) => e.textContent?.trim());
    expect(errores).toEqual(['Las contraseñas no coinciden']);
  });

  it('con un campo vacío sigue el aviso de campos requeridos', async () => {
    const fixture = crear();
    await enviar(fixture, ['', 'nueva12345', 'nueva12345']);
    expect(aviso.error).toHaveBeenCalledOnceWith(
      'Por favor, complete los campos requeridos',
    );
  });

  it('al guardar avisa, deja de contar como cambio sin guardar (A4) y va al inicio', async () => {
    const fixture = crear(true);
    cambiarClave.and.returnValue(of(respuestaSesion()));
    await enviar(fixture, ['vieja123', 'nueva12345', 'nueva12345']);
    expect(cambiarClave).toHaveBeenCalledOnceWith('vieja123', 'nueva12345');
    expect(aviso.exito).toHaveBeenCalled();
    expect(fixture.componentInstance.haySinEnviar()).toBeFalse();
    expect(navigate).toHaveBeenCalledOnceWith(['/']);
  });

  it('con datos escritos y sin guardar, haySinEnviar es verdadero', () => {
    const fixture = crear();
    const campo = (fixture.nativeElement as HTMLElement).querySelector(
      'input',
    ) as HTMLInputElement;
    expect(fixture.componentInstance.haySinEnviar()).toBeFalse();
    campo.value = 'algo';
    campo.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.haySinEnviar()).toBeTrue();
  });

  it('muestra el error del backend tal cual y no navega', async () => {
    const fixture = crear();
    const error = new Error('La clave actual no es correcta.');
    cambiarClave.and.returnValue(throwError(() => error));
    await enviar(fixture, ['mala', 'nueva12345', 'nueva12345']);
    expect(aviso.errorApi).toHaveBeenCalledOnceWith(
      error,
      'No se pudo cambiar la contraseña',
    );
    expect(navigate).not.toHaveBeenCalled();
    expect(fixture.componentInstance.haySinEnviar()).toBeTrue();
  });
});

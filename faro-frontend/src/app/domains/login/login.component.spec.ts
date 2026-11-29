import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../testing/sin-animaciones';
import { respuestaSesion } from '../../../testing/sesion-prueba';
import { AuthService } from '@services/auth/auth.service';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { AVISO_2FA_NO_DISPONIBLE, LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let login: jasmine.Spy;
  let cerrarSesion: jasmine.Spy;
  let navigateByUrl: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;
  let debeCambiarClave: ReturnType<typeof signal<boolean>>;

  function crear(volverA: string | null = null) {
    login = jasmine.createSpy('login');
    cerrarSesion = jasmine.createSpy('cerrarSesion');
    navigateByUrl = jasmine.createSpy('navigateByUrl').and.resolveTo(true);
    debeCambiarClave = signal(false);
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'advertencia',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: AuthService, useValue: { login, cerrarSesion } },
        { provide: SessionService, useValue: { debeCambiarClave } },
        { provide: AvisoService, useValue: aviso },
        { provide: Router, useValue: { navigateByUrl } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(volverA ? { volverA } : {}),
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    return fixture;
  }

  async function ingresar(
    fixture: ReturnType<typeof crear>,
    usuario = 'ana',
    clave = 'secreta123',
  ) {
    const el = fixture.nativeElement as HTMLElement;
    const campos = el.querySelectorAll('input');
    (campos[0] as HTMLInputElement).value = usuario;
    campos[0].dispatchEvent(new Event('input'));
    (campos[1] as HTMLInputElement).value = clave;
    campos[1].dispatchEvent(new Event('input'));
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    await fixture.whenStable();
  }

  it('con campos vacíos no llama a la API y avisa', async () => {
    const fixture = crear();
    await ingresar(fixture, '', '');
    expect(login).not.toHaveBeenCalled();
    expect(aviso.error).toHaveBeenCalled();
  });

  it('con sesión abierta va al inicio', async () => {
    const fixture = crear();
    login.and.returnValue(of(respuestaSesion()));
    await ingresar(fixture);
    expect(login).toHaveBeenCalledOnceWith('ana', 'secreta123');
    expect(navigateByUrl).toHaveBeenCalledOnceWith('/');
  });

  it('vuelve a la dirección pedida antes del login, solo si es interna', async () => {
    const fixture = crear('/productos');
    login.and.returnValue(of(respuestaSesion()));
    await ingresar(fixture);
    expect(navigateByUrl).toHaveBeenCalledOnceWith('/productos');

    TestBed.resetTestingModule();
    const externa = crear('//malo.com');
    login.and.returnValue(of(respuestaSesion()));
    await ingresar(externa);
    expect(navigateByUrl).toHaveBeenCalledOnceWith('/');
  });

  it('con clave temporal va directo a cambiar contraseña', async () => {
    const fixture = crear('/productos');
    login.and.returnValue(of(respuestaSesion({ debeCambiarClave: true })));
    debeCambiarClave.set(true);
    await ingresar(fixture);
    expect(navigateByUrl).toHaveBeenCalledOnceWith('/cambiar-contrasena');
  });

  it('con 2FA pendiente avisa, descarta el token temporal y no navega (A6)', async () => {
    const fixture = crear();
    login.and.returnValue(
      of({ estado: 'VERIFICAR_2FA', tokenTemporal: 'temporal' }),
    );
    await ingresar(fixture);
    expect(cerrarSesion).toHaveBeenCalledTimes(1);
    expect(aviso.advertencia).toHaveBeenCalledOnceWith(AVISO_2FA_NO_DISPONIBLE);
    expect(AVISO_2FA_NO_DISPONIBLE).not.toMatch(/F5/);
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('ante un error de la API lo avisa y no navega', async () => {
    const fixture = crear();
    const error = new Error('Credenciales inválidas');
    login.and.returnValue(throwError(() => error));
    await ingresar(fixture);
    expect(aviso.errorApi).toHaveBeenCalledOnceWith(
      error,
      'No se pudo ingresar',
    );
    expect(navigateByUrl).not.toHaveBeenCalled();
  });
});

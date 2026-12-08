import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../testing/sin-animaciones';
import { respuestaSesion } from '../../../testing/sesion-prueba';
import { AuthService } from '@services/auth/auth.service';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let login: jasmine.Spy;
  let cerrarSesion: jasmine.Spy;
  let configurar2fa: jasmine.Spy;
  let verificar2fa: jasmine.Spy;
  let navigateByUrl: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;
  let debeCambiarClave: ReturnType<typeof signal<boolean>>;

  function crear(volverA: string | null = null, usuario: string | null = null) {
    login = jasmine.createSpy('login');
    cerrarSesion = jasmine.createSpy('cerrarSesion');
    configurar2fa = jasmine.createSpy('configurar2fa').and.returnValue(NEVER);
    verificar2fa = jasmine.createSpy('verificar2fa');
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
        {
          provide: AuthService,
          useValue: { login, cerrarSesion, configurar2fa, verificar2fa },
        },
        { provide: SessionService, useValue: { debeCambiarClave } },
        { provide: AvisoService, useValue: aviso },
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                ...(volverA ? { volverA } : {}),
              }),
            },
          },
        },
      ],
    });
    const router = TestBed.inject(Router);
    // El correo llega en el `state` de la navegación en curso, no en la URL (A1 de V1).
    Object.defineProperty(router, 'currentNavigation', {
      value: signal(usuario ? { extras: { state: { usuario } } } : null),
    });
    navigateByUrl = spyOn(router, 'navigateByUrl').and.resolveTo(true);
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

  it('trae el correo precargado (del `state`, no de la URL) tras un registro cuyo login automático falló, y la clave vacía', () => {
    const fixture = crear(null, 'ana@correo.com');
    const campos = (fixture.nativeElement as HTMLElement).querySelectorAll(
      'input',
    );
    expect((campos[0] as HTMLInputElement).value).toBe('ana@correo.com');
    expect((campos[1] as HTMLInputElement).value).toBe('');
  });

  it('ofrece crear una cuenta (enlace a /registro)', () => {
    const fixture = crear();
    const enlace = (fixture.nativeElement as HTMLElement).querySelector(
      'a[href="/registro"]',
    );
    expect(enlace?.textContent).toContain('Crear una cuenta');
  });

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

  describe('2FA pendiente (F5)', () => {
    const el = (f: ReturnType<typeof crear>) => f.nativeElement as HTMLElement;

    it('con CONFIGURAR_2FA muestra el paso de configurar, sin cerrar la sesión ni navegar', async () => {
      const fixture = crear();
      login.and.returnValue(
        of({ estado: 'CONFIGURAR_2FA', tokenTemporal: 'temporal' }),
      );
      await ingresar(fixture);
      fixture.detectChanges();
      expect(el(fixture).querySelector('app-configurar-2fa')).not.toBeNull();
      expect(el(fixture).querySelector('app-verificar-2fa')).toBeNull();
      expect(el(fixture).querySelector('form input[type=password]')).toBeNull();
      expect(cerrarSesion).not.toHaveBeenCalled();
      expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('con VERIFICAR_2FA muestra el paso de verificar', async () => {
      const fixture = crear();
      login.and.returnValue(
        of({ estado: 'VERIFICAR_2FA', tokenTemporal: 'temporal' }),
      );
      await ingresar(fixture);
      fixture.detectChanges();
      expect(el(fixture).querySelector('app-verificar-2fa')).not.toBeNull();
      expect(el(fixture).querySelector('app-configurar-2fa')).toBeNull();
    });

    it('«Volver a ingresar» descarta el token temporal y devuelve el formulario de clave', async () => {
      const fixture = crear();
      login.and.returnValue(
        of({ estado: 'VERIFICAR_2FA', tokenTemporal: 'temporal' }),
      );
      await ingresar(fixture);
      fixture.detectChanges();
      const volver = Array.from(el(fixture).querySelectorAll('button')).find(
        (b) => b.textContent?.includes('Volver a ingresar'),
      );
      volver?.click();
      fixture.detectChanges();
      expect(cerrarSesion).toHaveBeenCalledTimes(1);
      expect(el(fixture).querySelector('app-verificar-2fa')).toBeNull();
      expect(el(fixture).querySelector('input[type=password]')).not.toBeNull();
    });

    it('verificar con un código válido entra al destino', async () => {
      const fixture = crear();
      login.and.returnValue(
        of({ estado: 'VERIFICAR_2FA', tokenTemporal: 'temporal' }),
      );
      verificar2fa.and.returnValue(of(respuestaSesion()));
      await ingresar(fixture);
      fixture.detectChanges();
      const campo = el(fixture).querySelector('app-verificar-2fa input');
      (campo as HTMLInputElement).value = '123456';
      campo?.dispatchEvent(new Event('input'));
      el(fixture)
        .querySelector('app-verificar-2fa form')
        ?.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
      expect(verificar2fa).toHaveBeenCalledOnceWith('123456');
      expect(navigateByUrl).toHaveBeenCalledOnceWith('/');
    });

    it('al activar, los códigos siguen visibles aunque la sesión ya esté guardada (A1)', async () => {
      const fixture = crear();
      login.and.returnValue(
        of({ estado: 'CONFIGURAR_2FA', tokenTemporal: 'temporal' }),
      );
      configurar2fa.and.returnValue(
        of({
          qr: 'data:image/png;base64,iVBORw0KGgo=',
          uri: 'otpauth://totp/FARO:ana?secret=ABCD',
          claveManual: 'ABCD EFGH',
        }),
      );
      const codigos = Array.from({ length: 10 }, (_, i) => `AAAA${i}-BBBB${i}`);
      verificar2fa.and.returnValue(
        of({ ...respuestaSesion(), codigosRespaldo: codigos }),
      );
      await ingresar(fixture);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const campo = el(fixture).querySelector('app-configurar-2fa input');
      (campo as HTMLInputElement).value = '123456';
      campo?.dispatchEvent(new Event('input'));
      el(fixture)
        .querySelector('app-configurar-2fa form')
        ?.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
      fixture.detectChanges();
      expect(el(fixture).querySelectorAll('.codigos-item').length).toBe(10);
      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(el(fixture).querySelector('input[type=password]')).toBeNull();
    });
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

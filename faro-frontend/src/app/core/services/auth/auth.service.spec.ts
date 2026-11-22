import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { environment } from '@environments/environment';
import { respuestaSesion } from '../../../../testing/sesion-prueba';
import { AuthService } from './auth.service';
import { CLAVE_SESION, SessionService } from './session.service';

describe('AuthService', () => {
  let auth: AuthService;
  let sesion: SessionService;
  let http: HttpTestingController;
  const api = environment.apiUrl;

  beforeEach(() => {
    localStorage.removeItem(CLAVE_SESION);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: Router,
          useValue: { navigate: () => Promise.resolve(true) },
        },
      ],
    });
    auth = TestBed.inject(AuthService);
    sesion = TestBed.inject(SessionService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    localStorage.removeItem(CLAVE_SESION);
  });

  it('login con OK guarda la sesión', () => {
    auth.login('ana', 'clave-1234').subscribe();
    const req = http.expectOne(`${api}/auth/login`);
    expect(req.request.body).toEqual({ usuario: 'ana', clave: 'clave-1234' });
    req.flush(respuestaSesion());
    expect(sesion.getToken()).toBe('token-1');
    expect(auth.estado2fa()).toBeNull();
  });

  it('login con 2FA no guarda sesión ni el token temporal en localStorage', () => {
    auth.login('admin', 'clave-1234').subscribe();
    http
      .expectOne(`${api}/auth/login`)
      .flush({ estado: 'VERIFICAR_2FA', tokenTemporal: 'temporal-xyz' });
    expect(sesion.hasToken()).toBeFalse();
    expect(auth.estado2fa()).toBe('VERIFICAR_2FA');
    expect(JSON.stringify({ ...localStorage })).not.toContain('temporal-xyz');
  });

  it('verificar2fa manda el token temporal y abre la sesión', () => {
    auth.login('admin', 'clave-1234').subscribe();
    http
      .expectOne(`${api}/auth/login`)
      .flush({ estado: 'CONFIGURAR_2FA', tokenTemporal: 'temporal-xyz' });
    auth.configurar2fa().subscribe();
    const configurar = http.expectOne(`${api}/auth/2fa/configurar`);
    expect(configurar.request.headers.get('Authorization')).toBe(
      'Bearer temporal-xyz',
    );
    configurar.flush({
      qr: 'data:image/png;base64,x',
      uri: 'otpauth://x',
      claveManual: 'ABCD',
    });

    auth.verificar2fa('123456').subscribe();
    const verificar = http.expectOne(`${api}/auth/2fa/verificar`);
    expect(verificar.request.body).toEqual({ codigo: '123456' });
    expect(verificar.request.headers.get('Authorization')).toBe(
      'Bearer temporal-xyz',
    );
    verificar.flush({ ...respuestaSesion(), codigosRespaldo: ['AAAAA-BBBBB'] });
    expect(sesion.getToken()).toBe('token-1');
    expect(auth.estado2fa()).toBeNull();
  });

  it('sin 2FA pendiente, verificar2fa falla sin pedir nada', () => {
    let error: unknown;
    auth.verificar2fa('123456').subscribe({ error: (e) => (error = e) });
    expect(error).toEqual(jasmine.any(Error));
    http.expectNone(`${api}/auth/2fa/verificar`);
  });

  it('cambiarClave guarda la sesión con el token nuevo', () => {
    sesion.guardar(respuestaSesion({ debeCambiarClave: true }));
    auth.cambiarClave('vieja-1234', 'nueva-12345').subscribe();
    http
      .expectOne(`${api}/auth/cambiar-clave`)
      .flush(respuestaSesion({ token: 'token-nuevo' }));
    expect(sesion.getToken()).toBe('token-nuevo');
    expect(sesion.debeCambiarClave()).toBeFalse();
  });

  it('refrescarSesion actualiza los permisos y cerrarSesion borra todo', () => {
    sesion.guardar(respuestaSesion());
    auth.refrescarSesion().subscribe();
    const { usuario, menu } = respuestaSesion();
    http.expectOne(`${api}/auth/sesion`).flush({ usuario, menu, permisos: [] });
    expect(sesion.puedeVer('productos')).toBeFalse();
    auth.cerrarSesion();
    expect(sesion.hasToken()).toBeFalse();
  });
});

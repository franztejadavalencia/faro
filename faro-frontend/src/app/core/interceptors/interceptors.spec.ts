import {
  HttpClient,
  HttpErrorResponse,
  HttpHeaders,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { environment } from '@environments/environment';
import { CLAVE_SESION, SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { respuestaSesion } from '../../../testing/sesion-prueba';
import { sesionExpiradaInterceptor } from './sesion-expirada.interceptor';
import { tokenInterceptor } from './token.interceptor';

describe('interceptores', () => {
  const api = environment.apiUrl;
  let http: HttpClient;
  let controlador: HttpTestingController;
  let sesion: SessionService;
  let navigate: jasmine.Spy;
  let avisoError: jasmine.Spy;
  const router = {
    url: '/',
    navigate: (() => Promise.resolve(true)) as unknown,
  };

  function configurar(urlActual: string) {
    localStorage.removeItem(CLAVE_SESION);
    navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    router.url = urlActual;
    router.navigate = navigate;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([tokenInterceptor, sesionExpiradaInterceptor]),
        ),
        provideHttpClientTesting(),
        { provide: Router, useValue: router },
      ],
    });
    http = TestBed.inject(HttpClient);
    controlador = TestBed.inject(HttpTestingController);
    sesion = TestBed.inject(SessionService);
    sesion.guardar(respuestaSesion());
    avisoError = spyOn(TestBed.inject(AvisoService), 'error');
  }

  function fallar(url: string, status: number) {
    http.get(url).subscribe({ error: () => undefined });
    controlador
      .expectOne(url)
      .flush({ message: 'x' }, { status, statusText: 'Error' });
  }

  afterEach(() => {
    controlador.verify();
    localStorage.removeItem(CLAVE_SESION);
  });

  describe('tokenInterceptor', () => {
    beforeEach(() => configurar('/'));

    it('pone el token de sesión a un pedido de la API', () => {
      http.get(`${api}/productos`).subscribe();
      const req = controlador.expectOne(`${api}/productos`);
      expect(req.request.headers.get('Authorization')).toBe('Bearer token-1');
      req.flush([]);
    });

    it('no pone el token a otro origen', () => {
      http.get('https://otro.sitio/datos').subscribe();
      const req = controlador.expectOne('https://otro.sitio/datos');
      expect(req.request.headers.has('Authorization')).toBeFalse();
      req.flush({});
    });

    it('no pisa una cabecera Authorization ya puesta (token temporal de la 2FA)', () => {
      const headers = new HttpHeaders({ Authorization: 'Bearer temporal' });
      http.post(`${api}/auth/2fa/verificar`, {}, { headers }).subscribe();
      const req = controlador.expectOne(`${api}/auth/2fa/verificar`);
      expect(req.request.headers.get('Authorization')).toBe('Bearer temporal');
      req.flush({});
    });
  });

  describe('sesionExpiradaInterceptor', () => {
    it('con 401 avisa, cierra la sesión y manda a /login con la pantalla y sus filtros', () => {
      configurar('/ventas?dia=2026-11-20');
      fallar(`${api}/ventas`, 401);
      expect(avisoError).toHaveBeenCalledOnceWith(
        'Su sesión ha expirado. Vuelva a iniciar sesión.',
      );
      expect(sesion.hasToken()).toBeFalse();
      expect(navigate).toHaveBeenCalledOnceWith(['/login'], {
        queryParams: { volverA: '/ventas?dia=2026-11-20' },
      });
    });

    it('avisa antes de cerrar la sesión', () => {
      configurar('/');
      avisoError.and.callFake(() => expect(sesion.hasToken()).toBeTrue());
      fallar(`${api}/ventas`, 401);
      expect(avisoError).toHaveBeenCalled();
    });

    it('con 401 en el inicio, manda a /login a secas', () => {
      configurar('/');
      fallar(`${api}/ventas`, 401);
      expect(navigate).toHaveBeenCalledOnceWith(['/login'], {});
    });

    it('el 401 del login y de la 2FA no tocan la sesión', () => {
      configurar('/login');
      fallar(`${api}/auth/login`, 401);
      fallar(`${api}/auth/2fa/verificar`, 401);
      fallar(`${api}/auth/2fa/configurar`, 401);
      expect(sesion.hasToken()).toBeTrue();
      expect(navigate).not.toHaveBeenCalled();
      expect(avisoError).not.toHaveBeenCalled();
    });

    it('otros errores no tocan la sesión y se relanzan', () => {
      configurar('/productos');
      let recibido: unknown;
      http.get(`${api}/productos`).subscribe({ error: (e) => (recibido = e) });
      controlador
        .expectOne(`${api}/productos`)
        .flush({}, { status: 403, statusText: 'Forbidden' });
      expect(sesion.hasToken()).toBeTrue();
      expect(recibido).toEqual(jasmine.any(HttpErrorResponse));
    });
  });
});

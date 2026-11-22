import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
} from '@angular/router';

import { CLAVE_SESION, SessionService } from '@services/auth/session.service';
import { MODULOS } from '@shared/constants/modulos';
import { respuestaSesion } from '../../../testing/sesion-prueba';
import { authGuard } from './auth.guard';
import { debeCambiarClaveGuard } from './debe-cambiar-clave.guard';
import { permisoGuard } from './permiso.guard';
import { redirectGuard } from './redirect.guard';

type Guard = (
  route: ActivatedRouteSnapshot,
  state: RouterStateSnapshot,
) => unknown;

describe('guards', () => {
  let navigate: jasmine.Spy;
  let sesion: SessionService;

  beforeEach(() => {
    localStorage.removeItem(CLAVE_SESION);
    navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    TestBed.configureTestingModule({
      providers: [{ provide: Router, useValue: { navigate } }],
    });
    sesion = TestBed.inject(SessionService);
  });
  afterEach(() => localStorage.removeItem(CLAVE_SESION));

  function ejecutar(
    guard: Guard,
    url: string,
    data: Record<string, unknown> = {},
  ) {
    const route = {
      data,
      routeConfig: { path: url.slice(1) },
    } as unknown as ActivatedRouteSnapshot;
    return TestBed.runInInjectionContext(() =>
      guard(route, { url } as RouterStateSnapshot),
    );
  }

  describe('authGuard', () => {
    it('con sesión, pasa', () => {
      sesion.guardar(respuestaSesion());
      expect(ejecutar(authGuard, '/productos')).toBeTrue();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('sin sesión, manda a /login con la dirección pedida y sus parámetros', () => {
      expect(
        ejecutar(authGuard, '/contabilidad/mayor?cuenta=3&producto=7'),
      ).toBeFalse();
      expect(navigate).toHaveBeenCalledOnceWith(['/login'], {
        queryParams: { volverA: '/contabilidad/mayor?cuenta=3&producto=7' },
      });
    });

    it('sin sesión y en el inicio, manda a /login a secas', () => {
      ejecutar(authGuard, '/');
      expect(navigate).toHaveBeenCalledOnceWith(['/login'], {});
    });

    it('una dirección que no es interna no se guarda', () => {
      ejecutar(authGuard, '//sitio.externo/x');
      expect(navigate).toHaveBeenCalledOnceWith(['/login'], {});
    });
  });

  describe('redirectGuard', () => {
    it('sin sesión deja ver el login', () => {
      expect(ejecutar(redirectGuard, '/login')).toBeTrue();
    });

    it('con sesión, el login lleva al inicio', () => {
      sesion.guardar(respuestaSesion());
      expect(ejecutar(redirectGuard, '/login')).toBeFalse();
      expect(navigate).toHaveBeenCalledOnceWith(['/']);
    });
  });

  describe('permisoGuard', () => {
    beforeEach(() => sesion.guardar(respuestaSesion()));

    for (const url of ['/productos', '/productos?linea=2', '/productos/15#x']) {
      it(`${url}: con «ver» del módulo de data.modulo, pasa`, () => {
        expect(
          ejecutar(permisoGuard, url, { modulo: MODULOS.PRODUCTOS }),
        ).toBeTrue();
        expect(navigate).not.toHaveBeenCalled();
      });
    }

    it('sin «ver», da acceso denegado', () => {
      expect(
        ejecutar(permisoGuard, '/contabilidad/diario', {
          modulo: MODULOS.LIBRO_DIARIO,
        }),
      ).toBeFalse();
      expect(navigate).toHaveBeenCalledOnceWith(['/acceso-denegado']);
    });

    it('otra opción del mismo módulo no alcanza', () => {
      expect(
        ejecutar(permisoGuard, '/ventas', { modulo: MODULOS.VENTAS }),
      ).toBeFalse();
    });

    it('una ruta sin data.modulo deniega (denegar por defecto)', () => {
      const error = spyOn(console, 'error');
      expect(ejecutar(permisoGuard, '/productos')).toBeFalse();
      expect(navigate).toHaveBeenCalledOnceWith(['/acceso-denegado']);
      expect(error).toHaveBeenCalled();
    });
  });

  describe('debeCambiarClaveGuard', () => {
    it('sin clave temporal, pasa', () => {
      sesion.guardar(respuestaSesion());
      expect(ejecutar(debeCambiarClaveGuard, '/productos')).toBeTrue();
    });

    it('con clave temporal, toda ruta lleva a cambiar contraseña', () => {
      sesion.guardar(respuestaSesion({ debeCambiarClave: true }));
      expect(ejecutar(debeCambiarClaveGuard, '/productos')).toBeFalse();
      expect(navigate).toHaveBeenCalledOnceWith(['/cambiar-contrasena']);
    });

    it('con clave temporal, deja entrar a cambiar contraseña', () => {
      sesion.guardar(respuestaSesion({ debeCambiarClave: true }));
      expect(ejecutar(debeCambiarClaveGuard, '/cambiar-contrasena')).toBeTrue();
      expect(
        ejecutar(debeCambiarClaveGuard, '/cambiar-contrasena?x=1'),
      ).toBeTrue();
      expect(navigate).not.toHaveBeenCalled();
    });
  });
});

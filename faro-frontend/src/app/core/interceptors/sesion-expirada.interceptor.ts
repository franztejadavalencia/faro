import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { RUTAS } from '@core/constants/rutas';
import { extrasLogin } from '@core/utils/direccion-interna.util';
import { rutaEnApi } from '@core/utils/url-api.util';
import { AuthService } from '@services/auth/auth.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';

/**
 * Un 401 de estas rutas no es una sesión vencida (decisión 123): el login con la clave mala y la
 * 2FA con el código malo responden 401 «Credenciales inválidas» sin que haya sesión.
 */
function es401DeSesion(ruta: string | null): boolean {
  if (ruta === null) return false;
  return ruta !== '/auth/login' && !ruta.startsWith('/auth/2fa/');
}

/**
 * Ante un 401 de la API avisa **antes** de cerrar la sesión, la cierra (también en las otras
 * pestañas) y lleva a `/login` con la pantalla donde venció, si es interna. Relanza el error.
 */
export const sesionExpiradaInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const authService = inject(AuthService);
  const aviso = inject(AvisoService);
  const msgService = inject(MsgService);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        es401DeSesion(rutaEnApi(req.url))
      ) {
        const direccion = router.url;
        aviso.error(msgService.errorSessionExpired);
        authService.cerrarSesion();
        void router.navigate([RUTAS.LOGIN], extrasLogin(direccion));
      }
      return throwError(() => error);
    }),
  );
};

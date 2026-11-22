import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { rutaEnApi } from '@core/utils/url-api.util';
import { SessionService } from '@services/auth/session.service';

/**
 * Pone el token de sesión **solo** a los pedidos a la API (decisión 123; SIAP-Dev lo pone a
 * todos) y no pisa una cabecera `Authorization` ya puesta (la del token temporal de la 2FA).
 */
export const tokenInterceptor: HttpInterceptorFn = (req, next) => {
  if (rutaEnApi(req.url) === null || req.headers.has('Authorization')) {
    return next(req);
  }
  const token = inject(SessionService).getToken();
  if (!token) return next(req);
  return next(
    req.clone({ headers: req.headers.set('Authorization', `Bearer ${token}`) }),
  );
};

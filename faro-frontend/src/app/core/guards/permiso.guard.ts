import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { RUTAS } from '@core/constants/rutas';
import { SessionService } from '@services/auth/session.service';

/** Clave de `data` con el código del módulo de la ruta (`MODULOS`, decisión 121). */
export const DATO_MODULO = 'modulo';

/**
 * Pide «ver» del módulo que la ruta declara en `data.modulo` (en FARO el permiso usa el código
 * del módulo y las rutas tienen dos segmentos: no sale de la URL como en SIAP-Dev). Una ruta sin
 * `data.modulo` deniega, como el backend (decisión 99). Solo oculta: el backend valida
 * (decisión 38).
 */
export const permisoGuard: CanActivateFn = (route) => {
  const modulo: unknown = route.data[DATO_MODULO];
  if (typeof modulo === 'string' && inject(SessionService).puedeVer(modulo))
    return true;
  if (typeof modulo !== 'string') {
    console.error(
      `permisoGuard: la ruta «${route.routeConfig?.path ?? ''}» no declara data.modulo`,
    );
  }
  void inject(Router).navigate([RUTAS.ACCESO_DENEGADO]);
  return false;
};

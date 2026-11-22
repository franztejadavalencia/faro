import { inject } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
} from '@angular/router';

import { RUTAS } from '@core/constants/rutas';
import { SessionService } from '@services/auth/session.service';

/**
 * Con `debeCambiarClave` (decisión 48), solo deja entrar a "Cambiar contraseña"; el backend
 * responde 403 al resto. Sirve como `canActivate` y `canActivateChild` (F4 lo pone en el layout,
 * para que también se revise al pasar de una pantalla hija a otra).
 */
export function debeCambiarClaveGuard(
  _route: ActivatedRouteSnapshot,
  state: RouterStateSnapshot,
): boolean {
  if (!inject(SessionService).debeCambiarClave()) return true;
  const ruta = state.url.split(/[?#]/, 1)[0];
  if (ruta === RUTAS.CAMBIAR_CONTRASENA) return true;
  void inject(Router).navigate([RUTAS.CAMBIAR_CONTRASENA]);
  return false;
}

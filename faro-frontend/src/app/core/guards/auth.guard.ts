import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { RUTAS } from '@core/constants/rutas';
import { extrasLogin } from '@core/utils/direccion-interna.util';
import { SessionService } from '@services/auth/session.service';

/** Sin sesión, al login; después del login se vuelve a la dirección pedida. */
export const authGuard: CanActivateFn = (_route, state) => {
  if (inject(SessionService).hasToken()) return true;
  void inject(Router).navigate([RUTAS.LOGIN], extrasLogin(state.url));
  return false;
};

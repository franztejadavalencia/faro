import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { RUTAS } from '@core/constants/rutas';
import { SessionService } from '@services/auth/session.service';

/** Con sesión, el login lleva al inicio. */
export const redirectGuard: CanActivateFn = () => {
  if (!inject(SessionService).hasToken()) return true;
  void inject(Router).navigate([RUTAS.INICIO]);
  return false;
};

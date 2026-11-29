import { Routes } from '@angular/router';

import { authGuard } from '@guards/auth.guard';
import { cambiosSinEnviarGuard } from '@guards/cambios-sin-enviar.guard';
import { debeCambiarClaveGuard } from '@guards/debe-cambiar-clave.guard';
import { redirectGuard } from '@guards/redirect.guard';

/**
 * `/login` sin sesión; el resto cuelga del layout, que exige sesión y, con clave temporal, solo deja
 * entrar a cambiar contraseña. Cada pantalla de módulo que llegue declarará `data: { modulo }` y
 * `permisoGuard` (decisión 121).
 */
export const routes: Routes = [
  {
    path: 'login',
    canActivate: [redirectGuard],
    loadComponent: () =>
      import('./domains/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    canActivate: [authGuard, debeCambiarClaveGuard],
    canActivateChild: [debeCambiarClaveGuard],
    loadComponent: () =>
      import('./layout/layout.component').then((m) => m.LayoutComponent),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./domains/inicio/inicio.component').then(
            (m) => m.InicioComponent,
          ),
      },
      {
        path: 'cambiar-contrasena',
        canDeactivate: [cambiosSinEnviarGuard],
        loadComponent: () =>
          import('./domains/usuario/cambiar-contrasena/cambiar-contrasena.component').then(
            (m) => m.CambiarContrasenaComponent,
          ),
      },
      {
        path: 'acceso-denegado',
        loadComponent: () =>
          import('@shared/pages/acceso-denegado/acceso-denegado.component').then(
            (m) => m.AccesoDenegadoComponent,
          ),
      },
      {
        path: '**',
        loadComponent: () =>
          import('@shared/pages/no-encontrada/no-encontrada.component').then(
            (m) => m.NoEncontradaComponent,
          ),
      },
    ],
  },
];

import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    // Temporal (F1): página para comprobar el tema. F4 la reemplaza por el layout y la borra.
    path: '',
    loadComponent: () =>
      import('./domains/muestra-tema/muestra-tema').then((m) => m.MuestraTema),
  },
  { path: '**', redirectTo: '' },
];

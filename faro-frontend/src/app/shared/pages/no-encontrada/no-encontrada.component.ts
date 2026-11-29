import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { RUTAS } from '@core/constants/rutas';

/**
 * Comodín dentro del layout (respuesta 5 de F4): una ruta del menú cuya pantalla todavía no existe, o
 * una dirección mal escrita. El menú sigue a la vista.
 */
@Component({
  selector: 'app-no-encontrada',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  template: `
    <section class="no-encontrada flex flex-col items-center gap-4 p-8">
      <mat-icon class="no-encontrada-icono" aria-hidden="true"
        >search_off</mat-icon
      >
      <h1 class="mat-headline-small no-encontrada-titulo">
        Página no encontrada
      </h1>
      <p class="mat-body-large no-encontrada-texto">
        Esta pantalla no existe o todavía no está disponible.
      </p>
      <a mat-flat-button [routerLink]="inicio">Volver al inicio</a>
    </section>
  `,
  styles: `
    .no-encontrada {
      max-width: 480px;
      margin: 10vh auto 0;
      text-align: center;
    }

    .no-encontrada-icono {
      width: 64px;
      height: 64px;
      font-size: 64px;
      color: var(--faro-azul);
    }

    .no-encontrada-titulo {
      margin: 0;
      color: var(--faro-azul);
    }

    .no-encontrada-texto {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class NoEncontradaComponent {
  protected readonly inicio = RUTAS.INICIO;
}

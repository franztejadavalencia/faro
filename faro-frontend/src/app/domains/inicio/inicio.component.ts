import { Component, computed, inject } from '@angular/core';

import { SessionService } from '@services/auth/session.service';

/** Inicio mínimo (respuesta 3 de F4): saludo y negocio. El dashboard lo reemplaza en V/R. */
@Component({
  selector: 'app-inicio',
  template: `
    <section class="p-2">
      <h1 class="mat-headline-small inicio-titulo">Hola, {{ nombre() }}</h1>
      @if (negocio(); as negocio) {
        <p class="mat-body-large inicio-negocio">{{ negocio }}</p>
      }
    </section>
  `,
  styles: `
    .inicio-titulo {
      margin: 0 0 4px;
      color: var(--faro-azul);
    }

    .inicio-negocio {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class InicioComponent {
  private readonly usuario = inject(SessionService).usuario;
  protected readonly nombre = computed(() => this.usuario()?.nombre ?? '');
  protected readonly negocio = computed(
    () => this.usuario()?.negocio?.nombre ?? '',
  );
}

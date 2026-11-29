import { Component, computed, inject } from '@angular/core';

import { SessionService } from '@services/auth/session.service';

/** Nombre del negocio de la sesión en la barra superior (vacío para el admin de plataforma). */
@Component({
  selector: 'app-header',
  template: `<span class="header-negocio">{{ negocio() }}</span>`,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .header-negocio {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: 600;
      color: var(--faro-azul);
    }
  `,
})
export class HeaderComponent {
  private readonly session = inject(SessionService);
  protected readonly negocio = computed(
    () => this.session.usuario()?.negocio?.nombre ?? '',
  );
}

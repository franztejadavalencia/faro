import { Component } from '@angular/core';

/**
 * Marca de FARO como texto (decisión 108: sin logo todavía). El tamaño sale del `font-size` de
 * quien la usa; cuando exista el logo se cambia solo este componente.
 */
@Component({
  selector: 'app-marca',
  template: `FARO<span class="marca-punto" aria-hidden="true"></span>`,
  styles: `
    :host {
      display: inline-flex;
      align-items: baseline;
      gap: 0.08em;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: var(--faro-azul);
      line-height: 1;
    }

    .marca-punto {
      width: 0.2em;
      height: 0.2em;
      border-radius: 50%;
      background: var(--faro-turquesa);
    }
  `,
})
export class MarcaComponent {}

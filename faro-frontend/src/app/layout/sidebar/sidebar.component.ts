import { Component } from '@angular/core';

import { SidemenuComponent } from '@layout/sidemenu/sidemenu.component';
import { MarcaComponent } from '@shared/components/marca/marca.component';

/** Marca de FARO y el menú que llega en la sesión. */
@Component({
  selector: 'app-sidebar',
  imports: [MarcaComponent, SidemenuComponent],
  template: `
    <div class="sidebar-marca"><app-marca /></div>
    <app-sidemenu />
  `,
  styles: `
    :host {
      display: block;
      padding-bottom: 16px;
    }

    .sidebar-marca {
      padding: 20px 24px 12px;
      font-size: 1.75rem;
    }
  `,
})
export class SidebarComponent {}

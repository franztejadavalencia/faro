import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SessionService } from '@services/auth/session.service';
import { MODULOS } from '@shared/constants/modulos';

/** Inicio mínimo (respuesta 3 de F4): saludo y negocio. El dashboard vive en su propia ruta (V11) y se enlaza desde aquí. */
@Component({
  selector: 'app-inicio',
  imports: [RouterLink],
  template: `
    <section class="p-2">
      <h1 class="mat-headline-small inicio-titulo">Hola, {{ nombre() }}</h1>
      @if (negocio(); as negocio) {
        <p class="mat-body-large inicio-negocio">{{ negocio }}</p>
      }
      @if (puedeVerDashboard()) {
        <p class="inicio-enlace">
          <a routerLink="/dashboard">Ver el dashboard</a>
        </p>
      }
      @if (puedeVerNegocios()) {
        <p class="inicio-enlace">
          <a routerLink="/plataforma/negocios">Ver los negocios</a>
        </p>
      }
      @if (puedeVerBitacoraPlataforma()) {
        <p class="inicio-enlace">
          <a routerLink="/plataforma/bitacora">Ver la bitácora de plataforma</a>
        </p>
      }
    </section>
  `,
  styles: `
    .inicio-titulo {
      margin: 0 0 4px;
      color: var(--faro-azul);
    }

    .inicio-enlace {
      margin: 16px 0 0;
    }

    .inicio-negocio {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class InicioComponent {
  private readonly session = inject(SessionService);
  private readonly usuario = this.session.usuario;
  protected readonly puedeVerDashboard = computed(() =>
    this.session.puedeVer(MODULOS.DASHBOARD),
  );
  protected readonly puedeVerNegocios = computed(() =>
    this.session.puedeVer(MODULOS.NEGOCIOS),
  );
  protected readonly puedeVerBitacoraPlataforma = computed(() =>
    this.session.puedeVer(MODULOS.BITACORA_PLATAFORMA),
  );
  protected readonly nombre = computed(() => this.usuario()?.nombre ?? '');
  protected readonly negocio = computed(
    () => this.usuario()?.negocio?.nombre ?? '',
  );
}

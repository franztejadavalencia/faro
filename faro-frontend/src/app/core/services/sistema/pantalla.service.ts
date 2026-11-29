import { inject, Injectable } from '@angular/core';
import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

/**
 * Anchos de pantalla de la aplicación (SPEC-45 D1). Hay dos cortes, cada uno con su señal:
 * - `celular` (< 600 px, `Breakpoints.XSmall`): el contenido. Su par en SCSS es el mixin
 *   `celular` de `assets/styles/_pantalla.scss`, con la misma consulta.
 * - `angosta` (< 960 px, `XSmall` + `Small`): solo el menú lateral, que va sobre el contenido.
 */
@Injectable({ providedIn: 'root' })
export class PantallaService {
  private readonly observador = inject(BreakpointObserver);

  readonly celular = toSignal(
    this.observador
      .observe(Breakpoints.XSmall)
      .pipe(map((estado) => estado.matches)),
    { initialValue: false },
  );

  readonly angosta = toSignal(
    this.observador
      .observe([Breakpoints.XSmall, Breakpoints.Small])
      .pipe(map((estado) => estado.matches)),
    { initialValue: false },
  );
}

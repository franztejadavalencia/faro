import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Contenido de una opción de `app-combobox` y `app-combobox-varios`: el texto y,
 * debajo, el motivo por el que no se puede elegir (en rojo, CB4) o la segunda
 * línea informativa.
 */
@Component({
  selector: 'app-combobox-opcion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="combobox-opcion-texto">{{ texto() }}</span>
    @if (codigo(); as codigo) {
      <span class="combobox-opcion-codigo">{{ codigo }}</span>
    }
    @if (motivo(); as motivo) {
      <span class="combobox-opcion-subtexto combobox-opcion-motivo">{{
        motivo
      }}</span>
    } @else if (subtexto(); as subtexto) {
      <span class="combobox-opcion-subtexto">{{ subtexto }}</span>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      line-height: 1.25;
      padding: 4px 0;
    }
    .combobox-opcion-codigo {
      font-size: 0.85em;
      opacity: 0.65;
    }
    .combobox-opcion-subtexto {
      font-size: 0.8em;
      opacity: 0.75;
    }
    .combobox-opcion-motivo {
      color: var(--mat-sys-error);
      opacity: 1;
    }
  `,
})
export class ComboboxOpcionComponent {
  readonly texto = input.required<string>();
  /** Código bajo el nombre (SPEC-40 D8). */
  readonly codigo = input<string | null | undefined>(null);
  readonly subtexto = input<string | null | undefined>(null);
  /** Motivo de una opción deshabilitada: reemplaza al subtexto. */
  readonly motivo = input<string | null | undefined>(null);
}

import {
  Component,
  computed,
  ElementRef,
  input,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { NgClass, NgTemplateOutlet } from '@angular/common';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatChipGrid, MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

import { ComboboxBase } from './combobox-base';
import {
  ResultadoSelector,
  SelectorDialogData,
} from './selector/selector-dialog.model';
import { ComboboxOpcionComponent } from './combobox-opcion.component';
import {
  buscarOpcion,
  COMBOBOX_NO_DISPONIBLE,
  filtrarOpciones,
} from './combobox.util';

interface ComboboxChip {
  id: unknown;
  texto: string;
  tooltip: string;
  noDisponible: boolean;
}

/**
 * Combobox de varios valores (SPEC-22, CB1–CB11): control de formulario cuyo
 * valor es un arreglo de ids. Lo elegido se ve como chips con X (salvo
 * `minimo`); la lista excluye lo elegido y el campo queda vacío para seguir
 * buscando (CB7). Un id que no está entre las opciones cargadas es un chip
 * «No disponible» en rojo (CB5).
 *
 * Sin `effect` ni `ngDoCheck` (ver `app-combobox`).
 */
@Component({
  selector: 'app-combobox-varios',
  imports: [
    NgClass,
    NgTemplateOutlet,
    MatAutocompleteModule,
    MatChipsModule,
    MatFormFieldModule,
    MatIcon,
    MatTooltipModule,
    ComboboxOpcionComponent,
  ],
  templateUrl: './combobox-varios.component.html',
  styleUrl: './combobox.component.scss',
})
export class ComboboxVariosComponent<T> extends ComboboxBase<T> {
  readonly options = input.required<readonly T[]>();
  readonly displayWith = input.required<(item: T) => string>();
  /** Texto corto del chip (el completo queda como tooltip). */
  readonly chipWith = input<(item: T) => string>();
  /** Tooltip del chip; sin ella, `displayWith`. */
  readonly tooltipWith = input<(item: T) => string>();
  /** Con esta cantidad de chips o menos, los chips no tienen X. */
  readonly minimo = input(0);

  protected readonly campo = viewChild(MatChipGrid);
  private readonly entradaChips =
    viewChild<ElementRef<HTMLInputElement>>('entradaChips');
  protected readonly ids = signal<unknown[]>([]);

  private readonly elegidos = computed(() => new Set(this.ids()));

  /** Con la lista vacía (carga en curso) no se pintan chips (CB5). */
  protected readonly chips = computed<ComboboxChip[]>(() => {
    const opciones = this.options();
    if (!opciones.length) return [];
    const display = this.displayWith();
    const corto = this.chipWith();
    const tooltip = this.tooltipWith();
    return this.ids().map((id) => {
      const opcion = buscarOpcion(opciones, this.valueWith(), id);
      if (!opcion) {
        return {
          id,
          texto: COMBOBOX_NO_DISPONIBLE,
          tooltip: '',
          noDisponible: true,
        };
      }
      return corto
        ? {
            id,
            texto: corto(opcion),
            tooltip: tooltip ? tooltip(opcion) : display(opcion),
            noDisponible: false,
          }
        : { id, texto: display(opcion), tooltip: '', noDisponible: false };
    });
  });

  protected readonly filtrado = computed(() =>
    filtrarOpciones(
      this.options(),
      this.escrito() ?? '',
      this.displayWith(),
      this.valueWith(),
      this.elegidos(),
    ),
  );

  protected readonly chipRemovible = computed(
    () => !this.deshabilitado() && this.ids().length > this.minimo(),
  );

  /** Al elegir, el autocompletado no deja texto en el campo. */
  protected readonly displayFn = (): string => '';

  /** `untracked`: un padre que llama a `setValue` en un `effect` no sigue el estado interno (SPEC-23 7.1). */
  writeValue(valor: unknown): void {
    untracked(() => {
      this.ids.set(Array.isArray(valor) ? [...valor] : []);
      this.escrito.set(null);
      this.desmarcarOpciones(new Set());
      this.pintar();
    });
  }

  protected elegir(item: T): void {
    this.escrito.set(null);
    if (!this.motivo(item)) {
      const nuevos = [...this.ids(), this.id(item)];
      this.ids.set(nuevos);
      // CB11: el padre puede cambiar el valor aquí (vuelve por `writeValue`).
      this.onChange(nuevos);
    }
    this.desmarcarOpciones(new Set());
    this.pintar();
  }

  protected override datosSelector(): SelectorDialogData {
    return {
      titulo: this.label() || 'Elija opciones',
      ayuda: this.hint() || undefined,
      modo: 'varios',
      filas: (texto) => {
        const f = filtrarOpciones(
          this.options(),
          texto,
          this.displayWith(),
          this.valueWith(),
        );
        return {
          hayMas: f.hayMas,
          filas: f.visibles.map((o) => ({
            clave: this.id(o),
            item: o,
            texto: this.displayWith()(o),
            subtexto: this.subtextWith()?.(o),
            motivo: this.motivo(o),
            clase: this.claseOpcion(o),
          })),
        };
      },
      elegidos: this.ids(),
      minimo: this.minimo(),
      plantilla: this.plantillaOpcion() as
        TemplateRef<{ $implicit: unknown }> | undefined,
    };
  }

  protected override aplicarSelector(resultado: ResultadoSelector): void {
    if (!('claves' in resultado)) return;
    // CB11: el padre puede cambiar el valor aquí (vuelve por `writeValue`).
    this.ids.set(resultado.claves);
    this.onChange(resultado.claves);
  }

  protected quitarChip(id: unknown): void {
    if (!this.chipRemovible()) return;
    const nuevos = this.ids().filter((x) => x !== id);
    this.ids.set(nuevos);
    this.onChange(nuevos);
    this.onTouched();
  }

  protected restaurar(): void {
    this.escrito.set(null);
    this.pintar();
  }

  /** El campo de los chips solo tiene lo tecleado (ver `app-combobox`). */
  private pintar(): void {
    const entrada = this.entradaChips()?.nativeElement;
    if (entrada) entrada.value = this.escrito() ?? '';
  }
}

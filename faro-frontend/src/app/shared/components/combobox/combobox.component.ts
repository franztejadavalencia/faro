import {
  Component,
  computed,
  input,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { NgClass, NgTemplateOutlet } from '@angular/common';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';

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

/**
 * Combobox de un valor (SPEC-22, CB1–CB11): control de formulario cuyo valor es
 * el id de la opción elegida o `null`. Se usa con `formControlName`,
 * `[formControl]` o `ngModel`. Lo tecleado solo filtra; el valor se fija al
 * elegir. Vacío = `placeholder` (D4); la X lo vuelve a ese caso.
 *
 * Sin `effect` ni `ngDoCheck`: el texto, la lista y «No disponible» salen de
 * `computed`, así que una referencia nueva en `[options]` solo recalcula.
 */
@Component({
  selector: 'app-combobox',
  imports: [
    NgClass,
    NgTemplateOutlet,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatIconButton,
    MatIcon,
    MatInput,
    ComboboxOpcionComponent,
  ],
  templateUrl: './combobox.component.html',
  styleUrl: './combobox.component.scss',
})
export class ComboboxComponent<T> extends ComboboxBase<T> {
  /** Muestra la X; `false` en selectores de contexto y campos angostos. */
  readonly clearable = input(true);
  readonly options = input.required<readonly T[]>();
  readonly displayWith = input.required<(item: T) => string>();
  /**
   * Opción en dos líneas: el nombre arriba (`nombreWith`; sin ella, `displayWith`) y el código debajo,
   * más chico y opaco (`codigoWith`). El campo y la búsqueda siguen con `displayWith`.
   */
  readonly nombreWith = input<(item: T) => string>();
  readonly codigoWith = input<(item: T) => string | null | undefined>();
  /** El objeto elegido, o `null` con la X; solo por acción del usuario. */
  readonly opcionElegida = output<T | null>();
  /**
   * Lo que el usuario escribe en el campo, en cada tecla. Para una lista que se busca en el servidor
   * (`busquedaExterna`): quien usa el combobox pide las opciones con ese texto.
   */
  readonly textoEscrito = output<string>();
  /**
   * Las `options` ya vienen filtradas por quien usa el combobox (búsqueda en el servidor, p. ej. por un
   * texto que `displayWith` no muestra): el combobox no vuelve a filtrarlas por el texto escrito.
   */
  readonly busquedaExterna = input(false);

  private readonly entrada = viewChild(MatInput);
  protected readonly campo = this.entrada;
  protected readonly valor = signal<unknown>(null);

  protected readonly seleccion = computed(() =>
    buscarOpcion(this.options(), this.valueWith(), this.valor()),
  );
  /** CB5: el valor no está entre las opciones cargadas. */
  protected readonly noDisponible = computed(
    () =>
      this.valor() != null && !this.seleccion() && this.options().length > 0,
  );
  protected readonly textoCampo = computed(() => {
    const escrito = this.escrito();
    if (escrito !== null) return escrito;
    const seleccion = this.seleccion();
    if (seleccion) return this.displayWith()(seleccion);
    return this.noDisponible() ? COMBOBOX_NO_DISPONIBLE : '';
  });
  protected readonly filtrado = computed(() =>
    filtrarOpciones(
      this.options(),
      this.busquedaExterna() ? '' : (this.escrito() ?? ''),
      this.displayWith(),
      this.valueWith(),
    ),
  );
  protected readonly muestraX = computed(
    () =>
      this.clearable() &&
      !this.deshabilitado() &&
      (this.valor() != null || !!this.escrito()),
  );

  /** Lo que el autocompletado escribe en el campo al elegir. */
  protected readonly displayFn = (item: T | null): string =>
    item == null ? '' : this.displayWith()(item);

  /** `untracked`: un padre que llama a `setValue` en un `effect` no sigue el estado interno (SPEC-23 7.1). */
  writeValue(valor: unknown): void {
    untracked(() => {
      this.valor.set(valor ?? null);
      this.escrito.set(null);
      this.desmarcarOpciones(new Set([valor]));
      this.pintar();
    });
  }

  protected override alEscribir(evento: Event): void {
    super.alEscribir(evento);
    this.textoEscrito.emit((evento.target as HTMLInputElement).value);
  }

  protected override alEnfocar(): void {
    super.alEnfocar();
    // «No disponible» no es texto para filtrar.
    if (this.noDisponible() && this.escrito() === null) {
      this.escrito.set('');
      this.pintar();
    }
  }

  protected override datosSelector(): SelectorDialogData {
    const display = this.displayWith();
    const nombre = this.nombreWith() ?? display;
    const externa = this.busquedaExterna();
    const valor = this.valor();
    return {
      titulo: this.label() || 'Elija una opción',
      ayuda: this.hint() || undefined,
      modo: 'uno',
      filas: (texto) => {
        const f = filtrarOpciones(
          this.options(),
          externa ? '' : texto,
          display,
          this.valueWith(),
        );
        return {
          hayMas: f.hayMas,
          filas: f.visibles.map((o) => ({
            clave: this.id(o),
            item: o,
            texto: nombre(o),
            codigo: this.codigoWith()?.(o),
            subtexto: this.subtextWith()?.(o),
            motivo: this.motivo(o),
            clase: this.claseOpcion(o),
          })),
        };
      },
      elegidos: valor != null ? [valor] : [],
      plantilla: this.plantillaOpcion() as
        TemplateRef<{ $implicit: unknown }> | undefined,
      alEscribir: externa ? (t) => this.textoEscrito.emit(t) : undefined,
    };
  }

  protected override aplicarSelector(resultado: ResultadoSelector): void {
    if ('item' in resultado) this.elegir(resultado.item as T);
  }

  protected elegir(item: T): void {
    if (this.motivo(item)) {
      this.restaurar();
      return;
    }
    const id = this.id(item);
    this.valor.set(id);
    this.escrito.set(null);
    // CB11: el padre puede cambiar el valor aquí (vuelve por `writeValue`).
    this.onChange(id);
    this.opcionElegida.emit(item);
    this.pintar();
  }

  /** X: borra el texto escrito y, si había valor, el valor. */
  protected limpiar(): void {
    this.escrito.set(null);
    if (this.valor() != null) {
      this.valor.set(null);
      this.onChange(null);
      this.opcionElegida.emit(null);
    }
    this.desmarcarOpciones(new Set());
    this.pintar();
    this.onTouched();
  }

  protected restaurar(): void {
    this.escrito.set(null);
    this.pintar();
  }

  /**
   * Escribe el texto en el campo ya mismo: el autocompletado de Material lo
   * cambia por su cuenta al elegir, y el enlace `[value]` solo escribe cuando
   * cambia el texto calculado.
   */
  private pintar(): void {
    const entrada = this.entrada();
    if (entrada) entrada.value = this.textoCampo();
  }
}

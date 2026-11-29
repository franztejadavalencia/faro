import {
  AfterViewInit,
  computed,
  contentChild,
  DestroyRef,
  Directive,
  EventEmitter,
  inject,
  Signal,
  input,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ControlValueAccessor,
  FormGroupDirective,
  NgControl,
  NgForm,
  Validators,
} from '@angular/forms';
import { Subject } from 'rxjs';
import {
  MatAutocomplete,
  MatAutocompleteTrigger,
} from '@angular/material/autocomplete';
import {
  MAT_FORM_FIELD_DEFAULT_OPTIONS,
  MatFormFieldAppearance,
  SubscriptSizing,
} from '@angular/material/form-field';

import { PantallaService } from '@services/sistema/pantalla.service';
import { comboboxIdPorDefecto } from './combobox.util';
import {
  ResultadoSelector,
  SelectorDialogData,
} from './selector/selector-dialog.model';
import { SelectorService } from './selector/selector.service';

/** El control de Material dentro del `mat-form-field` (`MatInput`, `MatChipGrid`). */
export interface ComboboxCampo {
  errorState: boolean;
  readonly stateChanges: Subject<void>;
}

/** `FormGroupDirective` o `NgForm` que contiene el combobox. */
interface ComboboxFormulario {
  readonly submitted: boolean;
  readonly ngSubmit: EventEmitter<unknown>;
}

/**
 * Lo común de `app-combobox` y `app-combobox-varios`: entradas, el enlace con
 * el formulario (`ControlValueAccessor` sobre el `NgControl` del propio
 * elemento), el estado de error y la salida del campo (CB2, CB11).
 *
 * Las funciones de entrada (`displayWith`, `valueWith`, `subtextWith`,
 * `disabledReason`, `optionClass`) son puras o leen señales: lo que se pinta se
 * calcula con `computed` y no se vuelve a evaluar si leen un campo común.
 */
@Directive()
export abstract class ComboboxBase<T>
  implements ControlValueAccessor, AfterViewInit
{
  readonly label = input('');
  readonly valueWith = input<(item: T) => unknown>(comboboxIdPorDefecto);
  /** Segunda línea opcional de cada opción. */
  readonly subtextWith = input<(item: T) => string | null | undefined>();
  /** Con texto, la opción se ve en rojo, deshabilitada y con el motivo (CB4). */
  readonly disabledReason = input<(item: T) => string | null | undefined>();
  /** Clase CSS extra por opción (`opcion-alerta`: rojo elegible, CB4). */
  readonly optionClass = input<(item: T) => string>();
  /** Significado del campo vacío (D4); deja la etiqueta siempre arriba. */
  readonly placeholder = input('');
  /** Ayuda bajo el campo (`mat-hint`), como en un `mat-select`. */
  readonly hint = input('');
  /** Apariencia del `mat-form-field`, para igualar a los campos vecinos. */
  readonly appearance = input<MatFormFieldAppearance>('fill');
  /**
   * Espacio de la ayuda y el error bajo el campo. Sin valor: `dynamic` si tiene `hint` (una
   * ayuda de más de una línea no se encima con lo de abajo, SPEC-38 R9) y, si no, el de
   * `MAT_FORM_FIELD_DEFAULT_OPTIONS` (`fixed` por defecto, como un `matInput`). Un valor
   * pasado gana.
   */
  readonly subscriptSizing = input<SubscriptSizing>();
  private readonly subscriptSizingGlobal =
    inject(MAT_FORM_FIELD_DEFAULT_OPTIONS, { optional: true })
      ?.subscriptSizing ?? 'fixed';
  protected readonly tamanoSubscript = computed<SubscriptSizing>(
    () =>
      this.subscriptSizing() ??
      (this.hint() ? 'dynamic' : this.subscriptSizingGlobal),
  );

  protected readonly plantillaOpcion =
    contentChild<TemplateRef<{ $implicit: T }>>('opcion');
  protected readonly disparador = viewChild(MatAutocompleteTrigger);
  protected readonly panel = viewChild(MatAutocomplete);

  protected readonly ngControl = inject(NgControl, {
    self: true,
    optional: true,
  });
  protected readonly deshabilitado = signal(false);
  /** Texto tecleado sin elegir; `null` = el campo muestra el valor. */
  protected readonly escrito = signal<string | null>(null);
  protected enFoco = false;
  /** En el celular la lista se elige en un diálogo y el campo no abre el teclado (D8). */
  protected readonly celular = inject(PantallaService).celular;
  private readonly selector = inject(SelectorService);

  protected onChange: (valor: unknown) => void = () => undefined;
  protected onTouched: () => void = () => undefined;
  private readonly destroyRef = inject(DestroyRef);
  private readonly formulario: ComboboxFormulario | null =
    inject(FormGroupDirective, { optional: true }) ??
    inject(NgForm, { optional: true });

  constructor() {
    if (this.ngControl) this.ngControl.valueAccessor = this;
  }

  /**
   * El control de Material del campo no tiene `NgControl` propio, así que no
   * calcula su error: se le copia el del formulario en cada evento del control
   * (valor, estado, tocado) y al enviar el formulario, sin revisar en cada
   * detección de cambios.
   */
  ngAfterViewInit(): void {
    this.noAbrirAlEnfocar();
    const control = this.ngControl?.control;
    if (!control) return;
    this.actualizarError();
    control.events
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.actualizarError());
    this.formulario?.ngSubmit
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.actualizarError());
  }

  /**
   * SPEC-25 R2: recibir el foco (Tab o el `autoFocus` de un diálogo) no
   * despliega la lista, como el `<select>` nativo y el combobox de WAI-ARIA. Se
   * abre con clic (también con el foco ya puesto), al escribir y con ↓ o Alt+↓,
   * que `MatAutocompleteTrigger` ya maneja. Material no tiene opción para esto:
   * se anula su `_handleFocus` (escucha de `focusin`) en esta instancia. Si una
   * versión de Material lo cambia, lo detectan las pruebas «enfocar no abre».
   */
  private noAbrirAlEnfocar(): void {
    const disparador = this.disparador() as unknown as
      { _handleFocus?: () => void } | undefined;
    if (disparador?._handleFocus) disparador._handleFocus = () => undefined;
  }

  abstract writeValue(valor: unknown): void;

  /** Las filas, el valor y las reglas de este combobox para el diálogo de selección del celular. */
  protected abstract datosSelector(): SelectorDialogData;

  /** Aplica lo que devolvió el diálogo (como si se hubiera elegido en el panel). */
  protected abstract aplicarSelector(resultado: ResultadoSelector): void;

  /**
   * Un toque en el campo, en el celular, abre el diálogo de selección. La X y el quitar de un chip (botones)
   * siguen siendo lo que son.
   */
  protected async alTocarCampo(evento: Event): Promise<void> {
    if (!this.celular() || this.deshabilitado()) return;
    if ((evento.target as HTMLElement).closest('button')) return;
    const resultado = await this.selector.abrir(this.datosSelector());
    this.onTouched();
    if (resultado) this.aplicarSelector(resultado);
  }

  protected abstract readonly campo: Signal<ComboboxCampo | undefined>;

  /** Vuelve a mostrar el valor (sale sin elegir, CB2). */
  protected abstract restaurar(): void;

  registerOnChange(fn: (valor: unknown) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(deshabilitado: boolean): void {
    untracked(() => this.deshabilitado.set(deshabilitado));
  }

  /**
   * Error visible como en un `matInput` (`ErrorStateMatcher` de Material):
   * control inválido y tocado, modificado o con el formulario enviado.
   */
  private actualizarError(): void {
    const control = this.ngControl;
    const campo = this.campo();
    if (!control || !campo) return;
    const error =
      !!control.invalid &&
      !!(control.touched || control.dirty || this.formulario?.submitted);
    if (campo.errorState !== error) {
      campo.errorState = error;
      campo.stateChanges.next();
    }
  }

  protected esRequerido(): boolean {
    return this.ngControl?.control?.hasValidator(Validators.required) ?? false;
  }

  protected motivo(item: T): string | null {
    return this.disabledReason()?.(item) || null;
  }

  protected claseOpcion(item: T): string {
    const clase = this.optionClass()?.(item) ?? '';
    return this.motivo(item) ? `${clase} opcion-alerta` : clase;
  }

  protected id(item: T): unknown {
    return this.valueWith()(item);
  }

  protected alEscribir(evento: Event): void {
    this.escrito.set((evento.target as HTMLInputElement).value);
  }

  protected alEnfocar(): void {
    this.enFoco = true;
  }

  /**
   * Perder el foco hacia el panel (el `mousedown` de una opción) no es salir:
   * restaurar ahí repinta la lista y corre la opción bajo el puntero.
   */
  protected alSalir(): void {
    this.enFoco = false;
    this.onTouched();
    if (this.disparador()?.panelOpen) return;
    this.restaurar();
  }

  /** Al cerrarse el panel (elegir, Esc, Tab o clic afuera) se sale sin elegir. */
  protected alCerrarPanel(): void {
    this.restaurar();
  }

  /** Quita la marca de Material de las opciones que ya no son el valor. */
  protected desmarcarOpciones(vigentes: ReadonlySet<unknown>): void {
    this.panel()?.options?.forEach((opcion) => {
      if (opcion.selected && !vigentes.has(this.id(opcion.value as T))) {
        opcion.deselect(false);
      }
    });
  }
}

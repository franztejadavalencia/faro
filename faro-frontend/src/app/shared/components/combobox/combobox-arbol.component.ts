import {
  Component,
  computed,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgClass } from '@angular/common';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption } from '@angular/material/core';
import { MatTooltip } from '@angular/material/tooltip';

import { ComboboxBase } from './combobox-base';
import {
  claveArbol,
  ComboboxArbolNivel,
  ComboboxArbolNodo,
  FilaArbol,
  filasDelArbol,
  indexarArbol,
  ramaDe,
} from './combobox-arbol.util';
import { COMBOBOX_NO_DISPONIBLE } from './combobox.util';
import {
  ResultadoSelector,
  SelectorDialogData,
} from './selector/selector-dialog.model';

/** Lo mínimo del `ListKeyManager` de Material que usa la flecha ← (activar al padre). */
interface GestorTeclas {
  setActiveItem(indice: number): void;
}

/**
 * Combobox de árbol (SPEC-23): elige un ítem o un componente viendo su lugar en
 * la estructura. Mismo contrato que `app-combobox` (CB1–CB11): control de
 * formulario cuyo valor es el id del ítem o del componente (según `nivel`) o
 * `null`; lo tecleado solo filtra y el valor se fija al elegir. En `mixto`
 * (SPEC-25) se eligen los dos y el valor es la clave (`'componente:5'`,
 * `'item:7'`), porque el id se repite entre tipos.
 *
 * Los nodos llegan armados (`armarNodosArbol`); `opcionElegida` emite el
 * `origen` del nodo. `disabledReason` y `subtextWith` reciben el nodo (con su
 * `origen`). Sin `effect` ni `ngDoCheck`: las filas salen de `computed`.
 */
@Component({
  selector: 'app-combobox-arbol',
  imports: [
    NgClass,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatIconButton,
    MatIcon,
    MatInput,
    MatTooltip,
  ],
  templateUrl: './combobox-arbol.component.html',
  styleUrl: './combobox-arbol.component.scss',
})
export class ComboboxArbolComponent<T> extends ComboboxBase<
  ComboboxArbolNodo<T>
> {
  readonly nodos = input.required<readonly ComboboxArbolNodo<T>[]>();
  /** Qué se elige: `item` (los componentes dan contexto), `componente` o `mixto` (los dos). */
  readonly nivel = input<ComboboxArbolNivel>('item');
  /** Todas las ramas abiertas y sin el botón de abrir y cerrar (árboles chicos, como las unidades organizacionales). */
  readonly expandido = input(false);
  /** Muestra la X; `false` en selectores de contexto y campos angostos. */
  readonly clearable = input(true);
  /** Ancho del panel (D3): más ancho que el campo y dentro de la pantalla. */
  readonly panelWidth = input<string | number>('min(640px, 92vw)');
  /** El `origen` elegido, o `null` con la X; solo por acción del usuario. */
  readonly opcionElegida = output<T | null>();

  private readonly entrada = viewChild(MatInput);
  protected readonly campo = this.entrada;
  protected readonly valor = signal<unknown>(null);
  /** Claves de los nodos abiertos (sin texto escrito). */
  protected readonly abiertos = signal<ReadonlySet<string>>(new Set());
  /** Con texto las ramas empiezan abiertas: las que el usuario cerró (se vacía al cambiar el texto). */
  protected readonly cerradosAlFiltrar = signal<ReadonlySet<string>>(new Set());

  /** Fila activada con ↑/↓ (la que deja `autoActiveFirstOption` no cuenta). */
  private activa: string | null = null;
  private navegado = false;
  /** Se eligió un nodo de contexto: se alterna y el panel vuelve a abrirse. */
  private reabrir = false;
  private scrollPanel = 0;

  protected readonly indice = computed(() =>
    indexarArbol(this.nodos(), this.nivel()),
  );
  protected readonly seleccion = computed(() => {
    const valor = this.valor();
    if (valor == null) return undefined;
    const nivel = this.nivel();
    return this.indice().nodo.get(
      nivel === 'mixto' ? String(valor) : claveArbol(nivel, valor),
    );
  });
  /** CB5: el valor no está entre los nodos cargados. */
  protected readonly noDisponible = computed(
    () => this.valor() != null && !this.seleccion() && this.nodos().length > 0,
  );
  protected readonly textoCampo = computed(() => {
    const escrito = this.escrito();
    if (escrito !== null) return escrito;
    const seleccion = this.seleccion();
    if (seleccion) return this.textoNodo(seleccion);
    return this.noDisponible() ? COMBOBOX_NO_DISPONIBLE : '';
  });
  /** Ruta del elegido («Obra gruesa › Bloque A»); la de `hint` se suma. */
  protected readonly ruta = computed(() => {
    const seleccion = this.seleccion();
    if (!seleccion) return '';
    const clave = claveArbol(seleccion.tipo, seleccion.id);
    return (this.indice().ruta.get(clave) ?? []).join(' › ');
  });
  protected readonly ayuda = computed(() =>
    [this.ruta(), this.hint()].filter(Boolean).join(' · '),
  );
  protected readonly tooltip = computed(() =>
    this.escrito() !== null || !this.seleccion()
      ? ''
      : [this.textoCampo(), this.ruta()].filter(Boolean).join(' — '),
  );
  protected readonly filas = computed(() =>
    filasDelArbol(
      this.indice(),
      this.abiertos(),
      this.escrito() ?? '',
      undefined,
      this.cerradosAlFiltrar(),
    ),
  );
  protected readonly muestraX = computed(
    () =>
      this.clearable() &&
      !this.deshabilitado() &&
      (this.valor() != null || !!this.escrito()),
  );

  /**
   * Lo que el autocompletado escribe en el campo al elegir: el elegido, o lo
   * que había si se tocó un nodo de contexto (que solo se abre o se cierra).
   */
  protected readonly displayFn = (
    nodo: ComboboxArbolNodo<T> | null,
  ): string => {
    if (nodo == null) return '';
    if (this.esContexto(nodo)) return this.escrito() ?? this.textoCampo();
    return this.textoNodo(nodo);
  };

  /** `untracked`: el padre puede escribir el formulario dentro de un `effect` (SPEC-23 7.1). */
  writeValue(valor: unknown): void {
    untracked(() => {
      this.valor.set(valor ?? null);
      this.escrito.set(null);
      this.desmarcarOpciones(new Set([valor]));
      this.pintar();
    });
  }

  protected textoNodo(nodo: ComboboxArbolNodo<T>): string {
    return nodo.codigo ? `${nodo.codigo} · ${nodo.texto}` : nodo.texto;
  }

  protected esContexto(nodo: ComboboxArbolNodo<T>): boolean {
    const nivel = this.nivel();
    return nivel !== 'mixto' && nodo.tipo !== nivel;
  }

  /** Valor del nodo: su clave en `mixto`, su id en los otros niveles. */
  protected override id(nodo: ComboboxArbolNodo<T>): unknown {
    return this.nivel() === 'mixto'
      ? claveArbol(nodo.tipo, nodo.id)
      : super.id(nodo);
  }

  /** P4: el árbol va en el `aria-label` (los `option` no admiten `aria-level`). */
  protected etiquetaFila(fila: FilaArbol<T>): string {
    const nodo = fila.nodo;
    const estado = fila.tieneHijos
      ? fila.abierto
        ? ', abierto'
        : ', cerrado'
      : '';
    return `${this.textoNodo(nodo)}, ${nodo.tipo}, nivel ${fila.profundidad + 1}${estado}`;
  }

  protected override alEnfocar(): void {
    super.alEnfocar();
    // «No disponible» no es texto para filtrar.
    if (this.noDisponible() && this.escrito() === null) {
      this.escrito.set('');
      this.pintar();
    }
  }

  protected override alEscribir(evento: Event): void {
    super.alEscribir(evento);
    this.navegado = false;
    this.cerradosAlFiltrar.set(new Set());
  }

  /** Al abrir: primer nivel abierto y la rama del valor actual. */
  protected alAbrir(): void {
    this.activa = null;
    this.navegado = false;
    if (this.reabrir) {
      // Vuelve a abrirse tras tocar un nodo de contexto: se deja como estaba.
      this.reabrir = false;
      const panel = this.panel()?.panel?.nativeElement;
      if (panel) panel.scrollTop = this.scrollPanel;
      return;
    }
    this.abiertos.set(this.abiertosAlAbrir());
  }

  /** Ramas abiertas al comenzar: todas con `expandido`; si no, el primer nivel y la rama del valor actual. */
  private abiertosAlAbrir(): Set<string> {
    const indice = this.indice();
    if (this.expandido()) return new Set(indice.hijos.keys());
    const abiertos = new Set<string>(indice.raices);
    const seleccion = this.seleccion();
    if (seleccion) {
      for (const clave of ramaDe(
        indice,
        claveArbol(seleccion.tipo, seleccion.id),
      )) {
        abiertos.add(clave);
      }
    }
    return abiertos;
  }

  protected override datosSelector(): SelectorDialogData {
    const valor = this.valor();
    return {
      titulo: this.label() || 'Elija una opción',
      ayuda: this.ayuda() || undefined,
      modo: 'arbol',
      filas: (texto, abiertos, cerrados) => {
        const f = filasDelArbol(
          this.indice(),
          abiertos,
          texto,
          undefined,
          cerrados,
        );
        return {
          hayMas: f.hayMas,
          filas: f.filas.map((fila) => ({
            clave: fila.clave,
            item: fila.nodo,
            texto: fila.nodo.texto,
            codigo: fila.nodo.codigo,
            subtexto: this.subtextWith()?.(fila.nodo),
            motivo: this.motivo(fila.nodo),
            clase: this.claseOpcion(fila.nodo),
            profundidad: fila.profundidad,
            tieneHijos: fila.tieneHijos,
            abierta: fila.abierto,
            contexto: this.esContexto(fila.nodo),
          })),
        };
      },
      elegidos:
        valor != null && this.seleccion() ? [this.claveFila(valor)] : [],
      abiertosIniciales: this.abiertosAlAbrir(),
      expandido: this.expandido(),
    };
  }

  /** Clave de la fila del valor (`mixto` ya trae la clave; en los otros niveles se arma con el nivel). */
  private claveFila(valor: unknown): string {
    const nivel = this.nivel();
    return nivel === 'mixto' ? String(valor) : claveArbol(nivel, valor);
  }

  protected override aplicarSelector(resultado: ResultadoSelector): void {
    if ('item' in resultado)
      this.elegir(resultado.item as ComboboxArbolNodo<T>);
  }

  protected alternar(clave: string): void {
    const conTexto = !!this.escrito();
    (conTexto ? this.cerradosAlFiltrar : this.abiertos).update((actuales) => {
      const nuevos = new Set(actuales);
      if (!nuevos.delete(clave)) nuevos.add(clave);
      return nuevos;
    });
  }

  /** La flecha de la fila abre o cierra sin elegir ni cerrar el panel. */
  protected alClicFlecha(evento: Event, clave: string): void {
    evento.stopPropagation();
    this.alternar(clave);
  }

  protected alActivar(opcion: MatOption | null): void {
    const nodo = opcion?.value as ComboboxArbolNodo<T> | undefined;
    this.activa = nodo ? claveArbol(nodo.tipo, nodo.id) : null;
  }

  /**
   * P3 (patrón de combobox con árbol de WAI-ARIA): con una fila activada por
   * ↑/↓, → abre el componente cerrado y ← lo cierra o activa al padre. Sin esa
   * fila, → y ← mueven el cursor del texto.
   */
  protected alTecla(evento: KeyboardEvent): void {
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      this.navegado = true;
      return;
    }
    if (this.expandido() || !this.navegado || this.activa === null) return;
    if (evento.key !== 'ArrowRight' && evento.key !== 'ArrowLeft') return;
    const filas = this.filas().filas;
    const posicion = filas.findIndex((f) => f.clave === this.activa);
    const fila = filas[posicion];
    if (!fila) return;
    if (evento.key === 'ArrowRight') {
      if (fila.tieneHijos && !fila.abierto) {
        evento.preventDefault();
        this.alternar(fila.clave);
      }
      return;
    }
    if (fila.tieneHijos && fila.abierto) {
      evento.preventDefault();
      this.alternar(fila.clave);
      return;
    }
    const padre = this.indice().padre.get(fila.clave);
    const indicePadre = filas.findIndex((f) => f.clave === padre);
    const gestor = (
      this.panel() as unknown as { _keyManager?: GestorTeclas } | undefined
    )?._keyManager;
    if (gestor && indicePadre >= 0) {
      evento.preventDefault();
      gestor.setActiveItem(indicePadre);
    }
  }

  protected elegir(nodo: ComboboxArbolNodo<T>): void {
    if (this.esContexto(nodo)) {
      // Un componente de contexto no se elige: se abre o se cierra y el panel
      // vuelve a abrirse donde estaba (Material lo cierra al elegir una opción).
      this.reabrir = true;
      this.scrollPanel = this.panel()?.panel?.nativeElement.scrollTop ?? 0;
      this.alternar(claveArbol(nodo.tipo, nodo.id));
      return;
    }
    if (this.motivo(nodo)) {
      this.restaurar();
      return;
    }
    const id = this.id(nodo);
    this.valor.set(id);
    this.escrito.set(null);
    // CB11: el padre puede cambiar el valor aquí (vuelve por `writeValue`).
    this.onChange(id);
    this.opcionElegida.emit(nodo.origen);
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

  protected override alCerrarPanel(): void {
    if (!this.reabrir) {
      super.alCerrarPanel();
      return;
    }
    // Se tocó un nodo de contexto: se conserva lo escrito y el panel se reabre.
    queueMicrotask(() => {
      this.pintar();
      this.disparador()?.openPanel();
    });
  }

  /** Escribe el texto en el campo ya mismo (ver `ComboboxComponent.pintar`). */
  private pintar(): void {
    const entrada = this.entrada();
    if (entrada) entrada.value = this.textoCampo();
  }
}

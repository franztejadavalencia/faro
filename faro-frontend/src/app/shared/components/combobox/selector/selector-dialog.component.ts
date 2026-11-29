import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { NgClass, NgTemplateOutlet } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

import { ComboboxOpcionComponent } from '../combobox-opcion.component';
import {
  FilaSelector,
  ResultadoSelector,
  SelectorDialogData,
} from './selector-dialog.model';

/**
 * La lista de selección de los combobox en el celular: un diálogo a pantalla completa con el nombre del
 * campo como título, un campo «Filtrar» arriba **sin foco** (el teclado sale solo al tocarlo) y la lista
 * debajo. Rigen las reglas de selección de los combobox (CB1–CB11): opciones no válidas en rojo con su motivo
 * y deshabilitadas, «Sin resultados», el tope con «Escriba para ver más» y las plantillas de opción.
 *
 * - `uno`: un toque elige y el diálogo se cierra.
 * - `varios`: casillas y «Listo» aplica; la X del título descarta.
 * - `arbol`: el árbol con sus flechas; un nodo de contexto solo se abre y se cierra.
 *
 * El diálogo no conoce el tipo de las opciones: el combobox le pasa filas armadas y recibe el `item` elegido
 * o las claves marcadas.
 */
@Component({
  selector: 'app-selector-dialog',
  imports: [
    NgClass,
    NgTemplateOutlet,
    MatButtonModule,
    MatDialogActions,
    MatDialogContent,
    MatDialogTitle,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    ComboboxOpcionComponent,
  ],
  templateUrl: './selector-dialog.component.html',
  styleUrl: './selector-dialog.component.scss',
})
export class SelectorDialogComponent {
  protected readonly data = inject<SelectorDialogData>(MAT_DIALOG_DATA);
  private readonly ref =
    inject<MatDialogRef<SelectorDialogComponent, ResultadoSelector>>(
      MatDialogRef,
    );
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly texto = signal('');
  /** Árbol: claves de los nodos abiertos (sin texto) y, con texto, de los que el usuario cerró. */
  protected readonly abiertos = signal<ReadonlySet<string>>(
    this.data.abiertosIniciales ?? new Set(),
  );
  protected readonly cerrados = signal<ReadonlySet<string>>(new Set());
  /** Varios: lo marcado, en el orden de elección. */
  protected readonly marcadas = signal<ReadonlySet<unknown>>(
    new Set(this.data.elegidos),
  );

  protected readonly resultado = computed(() =>
    this.data.filas(this.texto(), this.abiertos(), this.cerrados()),
  );
  protected readonly esArbol = this.data.modo === 'arbol';
  protected readonly esVarios = this.data.modo === 'varios';
  protected readonly conFlechas = this.esArbol && !this.data.expandido;
  protected readonly faltan = computed(() =>
    this.esVarios && this.marcadas().size < (this.data.minimo ?? 0)
      ? (this.data.minimo ?? 0)
      : 0,
  );

  constructor() {
    // El elegido a la vista al abrir; sin tocar el foco (no sale el teclado).
    afterNextRender(() => {
      const marcada = this.elemento.nativeElement.querySelector(
        '.selector-fila-marcada',
      );
      marcada?.scrollIntoView({ block: 'center' });
    });
  }

  protected alEscribir(valor: string) {
    this.texto.set(valor);
    this.cerrados.set(new Set());
    this.data.alEscribir?.(valor);
  }

  protected estaMarcada(fila: FilaSelector): boolean {
    return this.esVarios
      ? this.marcadas().has(fila.clave)
      : this.data.elegidos.includes(fila.clave);
  }

  protected tocar(fila: FilaSelector) {
    if (fila.motivo) return;
    if (this.esVarios) {
      this.marcadas.update((actuales) => {
        const nuevas = new Set(actuales);
        if (!nuevas.delete(fila.clave)) nuevas.add(fila.clave);
        return nuevas;
      });
      return;
    }
    if (fila.contexto) {
      this.alternar(fila);
      return;
    }
    this.ref.close({ item: fila.item });
  }

  /** La flecha de una fila abre o cierra la rama sin elegir. */
  protected alternar(fila: FilaSelector, evento?: Event) {
    evento?.stopPropagation();
    const clave = String(fila.clave);
    (this.texto() ? this.cerrados : this.abiertos).update((actuales) => {
      const nuevos = new Set(actuales);
      if (!nuevos.delete(clave)) nuevos.add(clave);
      return nuevos;
    });
  }

  protected listo() {
    if (this.faltan()) return;
    this.ref.close({ claves: [...this.marcadas()] });
  }

  protected cerrar() {
    this.ref.close();
  }
}

import { Component, computed, input, model } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';

import {
  indiceDeMes,
  mesActualEnLaPaz,
  mesDeIndice,
  mesDeTexto,
  OpcionMes,
  opcionDeMes,
} from '../../utils/mes.util';

/** Meses hacia atrás cuando no se conoce el mes de inicio del negocio. */
export const MESES_ATRAS_POR_DEFECTO = 24;

const aTexto = (indice: number): string => {
  const { anio, mes } = mesDeIndice(indice);
  return `${anio}-${String(mes).padStart(2, '0')}`;
};

/**
 * Selector de mes (`AAAA-MM`) con «mes anterior» y «mes siguiente» y la lista de meses (V8; lo usan el diario y el
 * cuadre y después el cierre y el análisis). El **tope** es el mes actual en La Paz (el backend rechaza un mes
 * futuro) y el **piso**, el mes de inicio del negocio si se conoce (`minimo`); si no, 24 meses atrás y el 400 del
 * backend explica el resto. Un valor fuera de ese rango (de una URL) se conserva en la lista para que se vea.
 */
@Component({
  selector: 'app-selector-mes',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
  ],
  templateUrl: './selector-mes.component.html',
  styleUrl: './selector-mes.component.scss',
})
export class SelectorMesComponent {
  /** El mes elegido, `AAAA-MM`. Es de dos vías: `[(valor)]`. */
  readonly valor = model<string | null>(null);
  /** El primer mes que se ofrece (`AAAA-MM` o `AAAA-MM-DD`); sin él, 24 meses atrás. */
  readonly minimo = input<string | null>(null);
  readonly label = input('Mes');

  protected readonly opciones = computed<OpcionMes[]>(() => {
    const actual = indiceDeMes(mesActualEnLaPaz());
    const desde = mesDeTexto(this.minimo() ?? '');
    const primero = desde
      ? Math.min(indiceDeMes(desde), actual)
      : actual - MESES_ATRAS_POR_DEFECTO;
    const indices = new Set<number>();
    for (let i = primero; i <= actual; i++) indices.add(i);
    const elegido = mesDeTexto(this.valor() ?? '');
    if (elegido) indices.add(indiceDeMes(elegido));
    return Array.from(indices)
      .sort((a, b) => a - b)
      .map((i) => ({ ...opcionDeMes(mesDeIndice(i)), valor: aTexto(i) }));
  });

  /** De los más nuevos a los más viejos, como se lee una lista de meses. */
  protected readonly lista = computed(() => [...this.opciones()].reverse());
  private readonly posicion = computed(() =>
    this.opciones().findIndex((o) => o.valor === this.valor()),
  );
  protected readonly hayAnterior = computed(() => this.posicion() > 0);
  protected readonly haySiguiente = computed(
    () => this.posicion() >= 0 && this.posicion() < this.opciones().length - 1,
  );

  protected anterior(): void {
    if (this.hayAnterior()) {
      this.valor.set(this.opciones()[this.posicion() - 1].valor);
    }
  }

  protected siguiente(): void {
    if (this.haySiguiente()) {
      this.valor.set(this.opciones()[this.posicion() + 1].valor);
    }
  }

  protected elegir(mes: string): void {
    this.valor.set(mes);
  }
}

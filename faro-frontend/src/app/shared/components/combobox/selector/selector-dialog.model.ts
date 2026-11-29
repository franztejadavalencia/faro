import { TemplateRef } from '@angular/core';

/** Una fila del selector, ya armada por el combobox que lo abre (sin conocer su tipo de opción). */
export interface FilaSelector {
  /** Id de la opción (o clave del nodo en el árbol): identifica la fila y lo marcado. */
  clave: unknown;
  /** Lo que se devuelve al combobox al elegirla; la plantilla de opción lo recibe como `$implicit`. */
  item: unknown;
  texto: string;
  codigo?: string | null;
  subtexto?: string | null;
  /** Con texto, la fila va en rojo, deshabilitada y con el motivo (CB4). */
  motivo?: string | null;
  /** Clase CSS extra de la opción (`opcion-alerta`). */
  clase?: string;
  /** Árbol: nivel de la fila. */
  profundidad?: number;
  tieneHijos?: boolean;
  abierta?: boolean;
  /** Árbol: un nodo de contexto no se elige, solo se abre y se cierra. */
  contexto?: boolean;
}

export interface FilasSelector {
  filas: FilaSelector[];
  /** Hay más coincidencias que las visibles («Escriba para ver más»). */
  hayMas: boolean;
}

export type ModoSelector = 'uno' | 'varios' | 'arbol';

export interface SelectorDialogData {
  titulo: string;
  /** Ayuda del campo (`hint`), bajo el filtro. */
  ayuda?: string;
  modo: ModoSelector;
  /**
   * Las filas según el texto del filtro. Lee señales del combobox, así que la lista se actualiza en vivo
   * (una búsqueda en el servidor que trae otras opciones con el diálogo abierto). `abiertos` y `cerrados`
   * son del árbol.
   */
  filas: (
    texto: string,
    abiertos: ReadonlySet<string>,
    cerrados: ReadonlySet<string>,
  ) => FilasSelector;
  /** Claves marcadas al abrir: el valor (uno, árbol) o los ids elegidos (varios). */
  elegidos: readonly unknown[];
  /** Plantilla de opción del combobox (`#opcion`); sin ella, nombre, código y subtexto. */
  plantilla?: TemplateRef<{ $implicit: unknown }>;
  /** Lo que se escribe en el filtro, para una búsqueda en el servidor (`busquedaExterna`). */
  alEscribir?: (texto: string) => void;
  /** Varios: con esta cantidad de elegidos o menos no se puede quitar ninguno. */
  minimo?: number;
  /** Árbol: ramas abiertas al comenzar; con `expandido` van todas abiertas y sin flechas. */
  abiertosIniciales?: ReadonlySet<string>;
  expandido?: boolean;
}

/** Lo que devuelve el selector; sin resultado (`undefined`) se cerró sin elegir. */
export type ResultadoSelector = { item: unknown } | { claves: unknown[] };

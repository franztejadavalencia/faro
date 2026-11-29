import { TextUtil } from '@shared/utils/text.util';

/** Opciones pintadas como máximo en la lista (CB9): Material no virtualiza el panel. */
export const COMBOBOX_TOPE_OPCIONES = 100;

/** Texto del campo cuando el valor no está entre las opciones cargadas (CB5). */
export const COMBOBOX_NO_DISPONIBLE = 'No disponible';

/** Id de la opción por defecto: `item.id`. */
export const comboboxIdPorDefecto = (item: unknown): unknown =>
  (item as { id?: unknown } | null)?.id;

export interface ComboboxFiltrado<T> {
  /** Las primeras `COMBOBOX_TOPE_OPCIONES` que coinciden. */
  visibles: T[];
  /** Hay más coincidencias que las visibles («Escriba para ver más»). */
  hayMas: boolean;
}

/**
 * Filtra por el texto tecleado sin tildes ni mayúsculas, excluye los ids de
 * `excluir` (modo varios) y corta en el tope.
 */
export function filtrarOpciones<T>(
  opciones: readonly T[],
  texto: string,
  displayWith: (item: T) => string,
  valueWith: (item: T) => unknown,
  excluir?: ReadonlySet<unknown>,
  tope = COMBOBOX_TOPE_OPCIONES,
): ComboboxFiltrado<T> {
  const buscado = TextUtil.normalize(texto);
  const visibles: T[] = [];
  for (const opcion of opciones) {
    if (excluir?.has(valueWith(opcion))) continue;
    if (buscado && !TextUtil.normalize(displayWith(opcion)).includes(buscado)) {
      continue;
    }
    if (visibles.length === tope) return { visibles, hayMas: true };
    visibles.push(opcion);
  }
  return { visibles, hayMas: false };
}

/** La opción cuyo id es `valor`, o `undefined` (también con `valor` nulo). */
export function buscarOpcion<T>(
  opciones: readonly T[],
  valueWith: (item: T) => unknown,
  valor: unknown,
): T | undefined {
  if (valor == null) return undefined;
  return opciones.find((opcion) => valueWith(opcion) === valor);
}

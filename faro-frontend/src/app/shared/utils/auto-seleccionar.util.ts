import { AbstractControl } from '@angular/forms';

export function idUnicaOpcion<T>(
  lista: T[] | undefined,
  getId: (item: T) => number,
): number | null {
  if (!lista || lista.length !== 1) return null;
  return getId(lista[0]);
}

/**
 * «Una sola opción → elegida» (SPEC-24): con exactamente una opción y el control vacío, la fija.
 * No marca el control `dirty` (no es un cambio del usuario). Devuelve la lista para usarlo dentro de
 * la carga (`loader` de un `resource`, que no sigue señales): sin `effect`.
 */
export function fijarUnicaOpcion<T>(
  control: AbstractControl,
  lista: T[],
  getId: (item: T) => number,
): T[] {
  const id = idUnicaOpcion(lista, getId);
  if (id != null && control.value == null) control.setValue(id);
  return lista;
}

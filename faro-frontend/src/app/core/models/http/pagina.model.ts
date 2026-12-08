/** Una página de un listado del backend (espejo de `PaginaDe<T>`): `pagina` desde 1, `tamano` hasta 100. */
export interface Pagina<T> {
  items: T[];
  total: number;
  pagina: number;
  tamano: number;
}

/** Tamaño de página que usan las listas de trabajo (el del backend por defecto). */
export const TAMANO_PAGINA = 50;

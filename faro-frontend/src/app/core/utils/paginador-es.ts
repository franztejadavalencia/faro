import { Provider } from '@angular/core';
import { MatPaginatorIntl } from '@angular/material/paginator';

/** Los textos del paginador de Material en español (V13): por defecto vienen en inglés. */
export function paginadorEnEspanol(): MatPaginatorIntl {
  const intl = new MatPaginatorIntl();
  intl.itemsPerPageLabel = 'Filas por página';
  intl.firstPageLabel = 'Primera página';
  intl.previousPageLabel = 'Página anterior';
  intl.nextPageLabel = 'Página siguiente';
  intl.lastPageLabel = 'Última página';
  intl.getRangeLabel = (pagina, tamano, total) => {
    if (total === 0 || tamano === 0) return `0 de ${total}`;
    const desde = pagina * tamano;
    // Una página más allá del total (URL vieja) sigue contando desde donde está.
    const hasta =
      desde < total ? Math.min(desde + tamano, total) : desde + tamano;
    return `${desde + 1} – ${hasta} de ${total}`;
  };
  return intl;
}

export const providePaginadorEnEspanol = (): Provider => ({
  provide: MatPaginatorIntl,
  useFactory: paginadorEnEspanol,
});

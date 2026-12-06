import { Decimal } from 'decimal.js';
import {
  PaginacionDto,
  TAMANO_PAGINA_MAXIMO,
  TAMANO_PAGINA_POR_DEFECTO,
} from '@common/dto/paginacion.dto';

/** Formatos de entrada de los números del catálogo: string con su escala (decisión 28). */
export const FORMATO_MONTO = /^\d{1,12}(\.\d{1,2})?$/;
export const FORMATO_CANTIDAD = /^\d{1,9}(\.\d{1,3})?$/;
/** Costo unitario: hasta 4 decimales (`numeric(14,4)`). */
export const FORMATO_COSTO = /^\d{1,10}(\.\d{1,4})?$/;
export const FORMATO_PORCENTAJE = /^\d{1,3}(\.\d{1,2})?$/;

/** Monto con 2 decimales, como lo devuelve la API. */
export const aMonto = (valor: Decimal): string => valor.toFixed(2);
/** Costo unitario con 4 decimales. */
export const aCosto = (valor: Decimal): string => valor.toFixed(4);
/** Cantidad con 3 decimales. */
export const aCantidad = (valor: Decimal): string => valor.toFixed(3);

/** Datos de una página: `pagina` desde 1 y un tamaño topado. */
export function datosDePagina(filtro: PaginacionDto): {
  pagina: number;
  tamano: number;
  saltar: number;
} {
  const pagina = filtro.pagina ?? 1;
  const tamano = Math.min(
    filtro.tamano ?? TAMANO_PAGINA_POR_DEFECTO,
    TAMANO_PAGINA_MAXIMO,
  );
  return { pagina, tamano, saltar: (pagina - 1) * tamano };
}

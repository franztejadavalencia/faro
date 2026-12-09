import {
  esMontoValido,
  normalizarNumero,
} from '../../catalogo/utils/producto.util';

export const DESCRIPCION_MAXIMA = 300;
export const FACTURA_MAXIMA = 30;
export const MOTIVO_MAXIMO = 500;

/** ¿El monto escrito es mayor que 0 y tiene el formato del backend (hasta 2 decimales)? */
export function esMontoPositivo(texto: string): boolean {
  return esMontoValido(texto) && !/^0+(\.0+)?$/.test(normalizarNumero(texto));
}

/**
 * El mes **anterior** al de una fecha `AAAA-MM-DD`, en texto: `"2026-12-09"` → `"noviembre de 2026"` (decisión 211:
 * el origen de la copia es el mes anterior al de la fecha elegida).
 */
export function mesAnteriorTexto(fecha: string): string {
  const [anio, mes] = [Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7))];
  return new Intl.DateTimeFormat('es', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(anio, mes - 2, 1)));
}

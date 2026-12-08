import { UnidadProducto } from '../models/producto.model';

/** Las unidades del catálogo con su nombre en pantalla. */
export const UNIDADES: readonly { codigo: UnidadProducto; nombre: string }[] = [
  { codigo: 'UNIDAD', nombre: 'Unidad' },
  { codigo: 'KILOGRAMO', nombre: 'Kilogramo' },
  { codigo: 'LITRO', nombre: 'Litro' },
  { codigo: 'METRO', nombre: 'Metro' },
];

export function nombreDeUnidad(unidad: UnidadProducto): string {
  return UNIDADES.find((u) => u.codigo === unidad)?.nombre ?? unidad;
}

/** Mismos formatos que el backend (`FORMATO_MONTO` y `FORMATO_CANTIDAD`): texto, sin `number`. */
export const FORMATO_MONTO = /^\d{1,12}(\.\d{1,2})?$/;
export const FORMATO_CANTIDAD = /^\d{1,9}(\.\d{1,3})?$/;

/** Lo escrito listo para enviar: recortado y con punto decimal (también acepta la coma). */
export function normalizarNumero(texto: string): string {
  return texto.trim().replace(',', '.');
}

export const esMontoValido = (texto: string): boolean =>
  FORMATO_MONTO.test(normalizarNumero(texto));

export const esCantidadValida = (texto: string): boolean =>
  FORMATO_CANTIDAD.test(normalizarNumero(texto));

/** ¿El texto es un número entero (`"3"`, `"3.0"`, `"3.000"`)? Con unidad `UNIDAD` el stock mínimo lo es. */
export function esEntero(texto: string): boolean {
  return /^\d+(\.0+)?$/.test(normalizarNumero(texto));
}

/**
 * Una cantidad de la API para mostrar, con coma decimal. Por unidad es entera: `"12.000"` → `"12"`; por kilo,
 * litro o metro conserva sus 3 decimales: `"2.500"` → `"2,500"`. Sin aritmética: se trabaja sobre el texto.
 */
export function cantidadLegible(
  valor: string | null | undefined,
  unidad: UnidadProducto,
): string {
  if (!valor || !/^-?\d+(\.\d+)?$/.test(valor)) return '—';
  const [entera, decimales = ''] = valor.split('.');
  if (unidad === 'UNIDAD' && /^0*$/.test(decimales)) return entera;
  return decimales ? `${entera},${decimales}` : entera;
}

import {
  EstadoAnalisis,
  ProductoResultado,
  ResultadoDeUtilidad,
} from '../models/analisis.model';

/** Cómo se ordena la tabla de productos. */
export type OrdenProductos =
  'VENTA' | 'UTILIDAD_MAYOR' | 'UTILIDAD_MENOR' | 'NOMBRE';

export const NOMBRES_ORDEN: Record<OrdenProductos, string> = {
  VENTA: 'Mayor venta neta',
  UTILIDAD_MAYOR: 'Mayor utilidad',
  UTILIDAD_MENOR: 'Menor utilidad',
  NOMBRE: 'Nombre',
};

const MONTO = /^(-?)(\d+)(?:\.(\d+))?$/;
const DECIMALES = 6;

/**
 * Un monto en texto como entero escalado a 6 decimales, para **comparar** sin `number` con decimales ni aritmética
 * de montos (decisión 129). Lo que no es un monto vale 0.
 */
export function montoEscalado(texto: string | null | undefined): bigint {
  const partes = texto ? MONTO.exec(texto) : null;
  if (!partes) return 0n;
  const [, signo, enteros, decimales = ''] = partes;
  const valor = BigInt(
    enteros + decimales.padEnd(DECIMALES, '0').slice(0, DECIMALES),
  );
  return signo ? -valor : valor;
}

/** Compara dos montos en texto: negativo si `a < b`, 0 si son iguales y positivo si `a > b`. */
export function compararMontos(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  const x = montoEscalado(a);
  const y = montoEscalado(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

const normalizar = (texto: string): string =>
  texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Los productos que coinciden con el texto (código o nombre, sin tildes) y con la línea elegida. */
export function filtrarProductos(
  productos: readonly ProductoResultado[],
  texto: string,
  idLinea: number | null,
): ProductoResultado[] {
  const q = normalizar(texto);
  return productos.filter(
    (p) =>
      (idLinea === null || p.idLinea === idLinea) &&
      (!q ||
        normalizar(p.codigo).includes(q) ||
        normalizar(p.nombre).includes(q)),
  );
}

/** Una copia ordenada; el orden por utilidad usa `utilidadNeta`, que solo llega con `ver_costos`. */
export function ordenarProductos(
  productos: readonly ProductoResultado[],
  orden: OrdenProductos,
): ProductoResultado[] {
  const copia = [...productos];
  switch (orden) {
    case 'VENTA':
      return copia.sort((a, b) => compararMontos(b.ventaNeta, a.ventaNeta));
    case 'UTILIDAD_MAYOR':
      return copia.sort((a, b) =>
        compararMontos(b.utilidadNeta, a.utilidadNeta),
      );
    case 'UTILIDAD_MENOR':
      return copia.sort((a, b) =>
        compararMontos(a.utilidadNeta, b.utilidadNeta),
      );
    case 'NOMBRE':
      return copia.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }
}

/** Las líneas que aparecen en los productos del mes (sin pedir `GET /lineas`), por nombre. */
export function lineasDeProductos(
  productos: readonly ProductoResultado[],
): { idLinea: number; nombre: string }[] {
  const porId = new Map<number, string>();
  for (const p of productos) porId.set(p.idLinea, p.linea);
  return Array.from(porId, ([idLinea, nombre]) => ({ idLinea, nombre })).sort(
    (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
  );
}

/** Una cantidad sin ceros de más y con coma: `"588.000"` → `"588"`, `"2.500"` → `"2,5"`. */
export function cantidadCorta(valor: string | null | undefined): string {
  if (!valor || !/^-?\d+(\.\d+)?$/.test(valor)) return '—';
  const [entera, decimales = ''] = valor.split('.');
  const sinCeros = decimales.replace(/0+$/, '');
  return sinCeros ? `${entera},${sinCeros}` : entera;
}

/** Un porcentaje con coma: `"32.50"` → `"32,50 %"`; sin valor, `"—"`. */
export function porcentajeLegible(valor: string | null | undefined): string {
  if (!valor || !/^-?\d+(\.\d+)?$/.test(valor)) return '—';
  return `${valor.replace('.', ',')} %`;
}

const RESULTADOS: Record<
  ResultadoDeUtilidad,
  { texto: string; icono: string }
> = {
  GANA: { texto: 'Gana', icono: 'trending_up' },
  PIERDE: { texto: 'Pierde', icono: 'trending_down' },
  NEUTRO: { texto: 'Neutro', icono: 'trending_flat' },
};

export const resultadoLegible = (
  r: ResultadoDeUtilidad,
): { texto: string; icono: string } => RESULTADOS[r];

const ESTADOS: Record<EstadoAnalisis, { texto: string; icono: string }> = {
  CERRADO: { texto: 'Cerrado', icono: 'lock' },
  PRELIMINAR: { texto: 'Vista preliminar', icono: 'visibility' },
};

export const estadoLegible = (
  e: EstadoAnalisis,
): { texto: string; icono: string } => ESTADOS[e];

/** ¿Los avisos hablan del prorrateo (el reparto de los gastos)? Entonces se ofrece ir a «Mi negocio». */
export const hablaDelProrrateo = (avisos: readonly string[]): boolean =>
  avisos.some((a) => /prorrateo|porcentaje|reparto/i.test(a));

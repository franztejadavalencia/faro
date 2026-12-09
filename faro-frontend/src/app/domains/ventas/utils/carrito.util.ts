import { normalizarNumero } from '../../catalogo/utils/producto.util';
import { MedioPago } from '../models/pos.model';

/**
 * Aritmética del carrito del POS (V5), siempre en enteros escalados (`bigint`), nunca `number` con decimales
 * (decisión 129). Reproduce la regla del backend (decisión 206): el importe de una línea es
 * `redondearMonto(cantidad × precio)` con `ROUND_HALF_UP` a 2 decimales. Solo informa al cajero: el total
 * **oficial** es el del comprobante.
 */

const NUMERO = /^(\d+)(?:\.(\d*))?$/;

/** Un número escrito → entero escalado a `decimales`; `null` si no es un número o trae más decimales. */
export function aEscala(texto: string, decimales: number): bigint | null {
  const partes = NUMERO.exec(normalizarNumero(texto));
  if (!partes) return null;
  const fraccion = partes[2] ?? '';
  if (fraccion.length > decimales) return null;
  return BigInt(partes[1] + fraccion.padEnd(decimales, '0'));
}

/** Centavos → texto con 2 decimales (`"1234.50"`), listo para el `MonedaPipe`. */
export function centavosATexto(centavos: bigint): string {
  const negativo = centavos < 0n;
  const texto = (negativo ? -centavos : centavos).toString().padStart(3, '0');
  return `${negativo ? '-' : ''}${texto.slice(0, -2)}.${texto.slice(-2)}`;
}

/** El importe de una línea en centavos: `cantidad (3 decimales) × precio (2)` redondeado a medios hacia arriba. */
export function importeDeLinea(
  cantidad: string,
  precio: string,
): bigint | null {
  const c = aEscala(cantidad, 3);
  const p = aEscala(precio, 2);
  if (c === null || p === null) return null;
  // Escala 10⁵ → 10²: se divide entre 1000 sumando medio para redondear hacia arriba.
  return (c * p + 500n) / 1000n;
}

/** La suma de las líneas (las que no son un número válido no suman), como texto con 2 decimales. */
export function totalDelCarrito(
  lineas: readonly { cantidad: string; precio: string }[],
): string {
  return centavosATexto(totalEnCentavos(lineas));
}

export function totalEnCentavos(
  lineas: readonly { cantidad: string; precio: string }[],
): bigint {
  let total = 0n;
  for (const l of lineas) total += importeDeLinea(l.cantidad, l.precio) ?? 0n;
  return total;
}

export type ResultadoVuelto =
  | { tipo: 'vuelto'; monto: string }
  | { tipo: 'exacto'; monto: string }
  | { tipo: 'falta'; monto: string };

/** Lo recibido contra el total: el vuelto, lo que falta o el pago justo. `null` si lo escrito no es un monto. */
export function vuelto(
  recibido: string,
  total: string,
): ResultadoVuelto | null {
  const r = aEscala(recibido, 2);
  const t = aEscala(total, 2);
  if (r === null || t === null) return null;
  const diferencia = r - t;
  if (diferencia === 0n) return { tipo: 'exacto', monto: '0.00' };
  return diferencia > 0n
    ? { tipo: 'vuelto', monto: centavosATexto(diferencia) }
    : { tipo: 'falta', monto: centavosATexto(-diferencia) };
}

/** Milésimas → cantidad en texto sin ceros de más (`2500n` → `"2.5"`, `3000n` → `"3"`). */
function milesimasATexto(milesimas: bigint): string {
  const entera = milesimas / 1000n;
  const fraccion = (milesimas % 1000n)
    .toString()
    .padStart(3, '0')
    .replace(/0+$/, '');
  return fraccion ? `${entera}.${fraccion}` : `${entera}`;
}

/** La cantidad más 1 (agregar otra vez un producto que ya está); `null` si no es una cantidad. */
export function sumarUno(cantidad: string): string | null {
  const m = aEscala(cantidad, 3);
  return m === null ? null : milesimasATexto(m + 1000n);
}

/** La cantidad menos 1, solo si sigue siendo mayor que 0; si no, `null`. */
export function restarUno(cantidad: string): string | null {
  const m = aEscala(cantidad, 3);
  return m === null || m - 1000n <= 0n ? null : milesimasATexto(m - 1000n);
}

/** ¿El producto no tiene stock? Solo informativo: el backend decide. */
export function sinStock(stock: string): boolean {
  const s = aEscala(stock, 3);
  return s !== null && s <= 0n;
}

/** ¿La cantidad pedida supera el stock que mostró la búsqueda? */
export function superaStock(cantidad: string, stock: string): boolean {
  const c = aEscala(cantidad, 3);
  const s = aEscala(stock, 3);
  return c !== null && s !== null && c > s;
}

export function nombreDeMedioPagoPos(medio: MedioPago): string {
  return medio === 'EFECTIVO' ? 'Efectivo' : 'QR (banco)';
}

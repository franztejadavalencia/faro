import { Decimal } from 'decimal.js';
import { UnidadProducto } from '../entities/producto.entity';

/**
 * Con `UNIDAD` la cantidad es entera, así que el stock mínimo también (spec §4.4). El `CHECK`
 * no puede mirar la unidad de otra fila: lo valida el servicio. `null` si es válido.
 */
export function errorDeStockMinimo(
  unidad: UnidadProducto,
  stockMinimo: Decimal.Value,
): string | null {
  if (unidad === 'UNIDAD' && !new Decimal(stockMinimo).isInteger()) {
    return 'Un producto por unidad lleva un stock mínimo entero.';
  }
  return null;
}

import { Decimal } from 'decimal.js';
import type { UnidadProducto } from '@catalogo/entities/producto.entity';
import type { AsientoConstruido } from '@contabilidad/types/asiento.types';
import {
  asientoAjuste,
  asientoInventarioInicial,
} from '@contabilidad/utils/constructores-asiento';
import type {
  SignoAjuste,
  TipoAjuste,
} from '../constants/inventario.constants';

/**
 * Reglas puras de los ajustes de inventario (D8, decisiones 178 y 199 a 202). El servicio las
 * aplica con las existencias ya bloqueadas.
 */

/** El signo lo da el tipo; el `CONTEO`, la diferencia con el stock (decisión 199). */
export const SIGNO_POR_TIPO: Record<TipoAjuste, SignoAjuste | null> = {
  INICIAL: 1,
  SOBRANTE: 1,
  MERMA: -1,
  ROTURA: -1,
  VENCIMIENTO: -1,
  CONTEO: null,
};

/**
 * `CONTEO` (decisión 199): la cantidad contada menos el stock. Positiva entra, negativa sale y en
 * 0 no hay línea (`null`).
 */
export function diferenciaDeConteo(
  contada: Decimal,
  stock: Decimal,
): { signo: SignoAjuste; cantidad: Decimal } | null {
  const diferencia = contada.minus(stock);
  if (diferencia.isZero()) return null;
  return diferencia.isPositive()
    ? { signo: 1, cantidad: diferencia }
    : { signo: -1, cantidad: diferencia.neg() };
}

/** Un producto por `UNIDAD` se mueve en cantidades enteras. `null` si sirve. */
export function errorDeCantidad(
  producto: { nombre: string; unidad: UnidadProducto },
  cantidad: Decimal,
): string | null {
  if (producto.unidad === 'UNIDAD' && !cantidad.isInteger()) {
    return `«${producto.nombre}» se cuenta por unidad: la cantidad debe ser entera.`;
  }
  return null;
}

/**
 * El asiento de un ajuste desde sus líneas (con el valor ya calculado): Inventario / Capital para
 * el `INICIAL` y Pérdidas o Sobrantes para el resto. Lo usan el registro y la anulación, que lo
 * rearma para comprobar un `null` de `delDocumento` (decisión 191).
 */
export function construidoDelAjuste(ajuste: {
  numero: number;
  tipo: TipoAjuste;
  lineas: readonly { idProducto: number; signo: SignoAjuste; valor: Decimal }[];
}): AsientoConstruido {
  if (ajuste.tipo === 'INICIAL') {
    return asientoInventarioInicial({
      numero: ajuste.numero,
      lineas: ajuste.lineas,
    });
  }
  return asientoAjuste({
    numero: ajuste.numero,
    tipo: ajuste.tipo,
    lineas: ajuste.lineas,
  });
}

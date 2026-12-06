import { Decimal } from 'decimal.js';
import type { MedioPago } from '@common/constants/documentos.constants';
import { redondearCosto, redondearMonto } from '@common/utils/math.utils';
import type { AsientoConstruido } from '@contabilidad/types/asiento.types';
import {
  asientoCostoVenta,
  asientoVenta,
  unirAsientos,
} from '@contabilidad/utils/constructores-asiento';
import { desglosarImpuestos, Tasas } from '@contabilidad/utils/impuestos';

/**
 * Armado puro de una venta (D10; decisiones 170, 172, 173, 192, 206 y 207).
 *
 * - **POS** (decisión 206): el precio es el del catálogo, leído en el servidor;
 *   `bruto = redondearMonto(cantidad × precio)`.
 * - **Resumida** (decisión 207): cantidad e importe, como las compras; `bruto = importe` y el
 *   precio unitario es informativo, a 4 decimales.
 *
 * El IVA y el IT salen del total por mayor resto; `neto` es la venta neta de la línea (VN_i) y
 * `costo` el costo de lo vendido (CV_i), calculado antes con `valuarSalida` (decisión 200).
 */

const CERO = new Decimal(0);

/** El bruto y el precio de una línea del POS: el precio del catálogo. */
export function lineaDePos(
  cantidad: Decimal,
  precioVenta: Decimal,
): { precioUnitario: Decimal; bruto: Decimal } {
  return {
    precioUnitario: precioVenta,
    bruto: redondearMonto(cantidad.times(precioVenta)),
  };
}

/** El bruto y el precio de una línea resumida: el importe cobrado y su precio informativo. */
export function lineaResumida(
  cantidad: Decimal,
  importe: Decimal,
): { precioUnitario: Decimal; bruto: Decimal } {
  return {
    precioUnitario: redondearCosto(importe.div(cantidad)),
    bruto: importe,
  };
}

export interface LineaVentaEntrada {
  idProducto: number;
  cantidad: Decimal;
  precioUnitario: Decimal;
  bruto: Decimal;
  /** El de `valuarSalida`. */
  costo: Decimal;
}

export interface LineaVentaArmada extends LineaVentaEntrada {
  descuento: Decimal;
  iva: Decimal;
  it: Decimal;
  neto: Decimal;
}

export interface VentaArmada {
  lineas: LineaVentaArmada[];
  totalBruto: Decimal;
  totalDescuento: Decimal;
  totalIva: Decimal;
  totalIt: Decimal;
  /** La venta neta (VN). */
  totalNeto: Decimal;
  /** Σ costo (CV). */
  totalCosto: Decimal;
}

export function armarVenta(
  lineas: readonly LineaVentaEntrada[],
  tasas: Tasas,
): VentaArmada {
  const desglose = desglosarImpuestos(
    lineas.map((l) => ({ bruto: l.bruto, descuento: CERO })),
    tasas,
  );
  return {
    lineas: lineas.map((l, i) => {
      const { descuento, iva, it, neto } = desglose.lineas[i];
      return { ...l, descuento, iva, it, neto };
    }),
    totalBruto: desglose.totalBruto,
    totalDescuento: desglose.totalDescuento,
    totalIva: desglose.totalIva,
    totalIt: desglose.totalIt,
    totalNeto: desglose.totalNeto,
    totalCosto: lineas.reduce((s, l) => s.plus(l.costo), CERO),
  };
}

/**
 * El asiento de una venta desde lo guardado (decisión 170): la venta y su costo en **un** asiento.
 * Lo usan el registro y la anulación, que lo rearma para comprobar un `null` (decisión 191).
 */
export function construidoDeVenta(venta: {
  numero: number;
  medioPago: MedioPago;
  totalBruto: Decimal;
  totalDescuento: Decimal;
  totalIva: Decimal;
  totalIt: Decimal;
  lineas: readonly {
    idProducto: number;
    neto: Decimal;
    it: Decimal;
    costo: Decimal;
  }[];
}): AsientoConstruido {
  return unirAsientos(
    asientoVenta(venta),
    asientoCostoVenta({ numero: venta.numero, lineas: venta.lineas }),
  );
}

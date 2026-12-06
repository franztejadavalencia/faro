import { Decimal } from 'decimal.js';
import type { MedioPago } from '@common/constants/documentos.constants';
import { redondearCosto } from '@common/utils/math.utils';
import type { AsientoConstruido } from '@contabilidad/types/asiento.types';
import { asientoCompra } from '@contabilidad/utils/constructores-asiento';
import { desglosarImpuestos, Tasas } from '@contabilidad/utils/impuestos';

/**
 * Armado puro de una compra (D9, decisiones 172, 173, 192 y 204). El usuario escribe la cantidad
 * y el **importe** de cada línea (lo pagado): `bruto = importe`, el IVA sale del total por mayor
 * resto, `neto = bruto − iva` (el costo, lo que entra al kardex) y los dos unitarios son
 * informativos, a 4 decimales.
 */

export interface LineaCompraEntrada {
  idProducto: number;
  cantidad: Decimal;
  importe: Decimal;
}

export interface LineaCompraArmada {
  idProducto: number;
  cantidad: Decimal;
  /** `importe / cantidad`, informativo. */
  precioUnitario: Decimal;
  bruto: Decimal;
  descuento: Decimal;
  iva: Decimal;
  neto: Decimal;
  /** `neto / cantidad`: el costo unitario del kardex (§7 Documentos). */
  costoUnitario: Decimal;
}

export interface CompraArmada {
  lineas: LineaCompraArmada[];
  totalBruto: Decimal;
  totalDescuento: Decimal;
  totalIva: Decimal;
  totalNeto: Decimal;
}

export function armarCompra(
  lineas: readonly LineaCompraEntrada[],
  tasas: Tasas,
): CompraArmada {
  const desglose = desglosarImpuestos(
    lineas.map((l) => ({ bruto: l.importe, descuento: new Decimal(0) })),
    tasas,
  );
  return {
    lineas: lineas.map((l, i) => {
      const { bruto, descuento, iva, neto } = desglose.lineas[i];
      return {
        idProducto: l.idProducto,
        cantidad: l.cantidad,
        precioUnitario: redondearCosto(l.importe.div(l.cantidad)),
        bruto,
        descuento,
        iva,
        neto,
        costoUnitario: redondearCosto(neto.div(l.cantidad)),
      };
    }),
    totalBruto: desglose.totalBruto,
    totalDescuento: desglose.totalDescuento,
    totalIva: desglose.totalIva,
    totalNeto: desglose.totalNeto,
  };
}

/** El asiento de una compra desde lo guardado: el registro y la anulación (decisión 191). */
export function construidoDeCompra(compra: {
  numero: number;
  medioPago: MedioPago;
  totalIva: Decimal;
  totalNeto: Decimal;
  lineas: readonly { idProducto: number; neto: Decimal }[];
}): AsientoConstruido {
  return asientoCompra(compra);
}

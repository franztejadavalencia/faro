import { Decimal } from 'decimal.js';
import type { MedioPago } from '@common/constants/documentos.constants';
import type { AsientoConstruido } from '@contabilidad/types/asiento.types';
import { asientoGasto } from '@contabilidad/utils/constructores-asiento';
import { desglosarImpuestos, Tasas } from '@contabilidad/utils/impuestos';
import { primerDiaDelMes } from '@plataforma/utils/fechas-periodo';

/**
 * Reglas puras de los gastos (D11; spec §4.7, §5.1 y §5.9; decisiones 172, 173 y 210 a 212).
 */

/**
 * El desglose de un gasto: el monto es lo pagado (`bruto`); el IVA 13 % solo con factura y nunca IT
 * (`tasasDelDocumento('GASTO', …)`); `neto = bruto − iva` es lo que va a la cuenta de la categoría.
 */
export function armarGasto(
  bruto: Decimal,
  tasas: Tasas,
): { bruto: Decimal; iva: Decimal; neto: Decimal } {
  const [linea] = desglosarImpuestos(
    [{ bruto, descuento: new Decimal(0) }],
    tasas,
  ).lineas;
  return { bruto: linea.bruto, iva: linea.iva, neto: linea.neto };
}

/** El asiento de un gasto desde lo guardado: el registro y la anulación (decisión 191). */
export function construidoDeGasto(gasto: {
  numero: number;
  descripcion: string;
  medioPago: MedioPago;
  idCuentaGasto: number;
  bruto: Decimal;
  iva: Decimal;
  neto: Decimal;
}): AsientoConstruido {
  return asientoGasto(gasto);
}

/** El mes anterior al de `fecha`: de su primer a su último día (decisión 211). */
export function mesAnterior(fecha: string): { desde: string; hasta: string } {
  const [anio, mes] = [Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7))];
  const ultimo = new Date(Date.UTC(anio, mes - 1, 0)); // el día 0 = el último del mes anterior
  const hasta = ultimo.toISOString().slice(0, 10);
  return { desde: primerDiaDelMes(hasta), hasta };
}

/**
 * Si `origen` se puede copiar con fecha `fecha` (decisiones 210 y 211): vigente, recurrente y del
 * mes anterior al de `fecha`. `null` si sirve; si no, el motivo.
 */
export function errorDeOrigen(
  origen: {
    numero: number;
    fecha: string;
    esRecurrente: boolean;
    anulado: boolean;
  },
  fecha: string,
): string | null {
  const { desde, hasta } = mesAnterior(fecha);
  if (origen.anulado) return `El gasto N° ${origen.numero} está anulado.`;
  if (!origen.esRecurrente) {
    return `El gasto N° ${origen.numero} no es recurrente.`;
  }
  if (origen.fecha < desde || origen.fecha > hasta) {
    return `El gasto N° ${origen.numero} no es del mes anterior al de la copia (${desde.slice(0, 7)}).`;
  }
  return null;
}

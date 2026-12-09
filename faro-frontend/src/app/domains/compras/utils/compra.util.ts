import { CompraResumen, MedioPago } from '../models/compra.model';

/** Líneas por compra (`MAX_LINEAS_COMPRA` del backend). */
export const MAX_LINEAS_COMPRA = 200;
export const OBSERVACION_MAXIMA = 500;
export const FACTURA_MAXIMA = 30;

export const MEDIOS_PAGO: readonly { codigo: MedioPago; nombre: string }[] = [
  { codigo: 'EFECTIVO', nombre: 'Efectivo' },
  { codigo: 'BANCO', nombre: 'Banco' },
];

export function nombreDeMedioPago(medio: MedioPago): string {
  return MEDIOS_PAGO.find((m) => m.codigo === medio)?.nombre ?? medio;
}

/** «Con factura N.º 123», «Con factura» o «Sin factura». */
export function textoDeFactura(
  compra: Pick<CompraResumen, 'conFactura' | 'numeroFactura'>,
): string {
  if (!compra.conFactura) return 'Sin factura';
  return compra.numeroFactura
    ? `Con factura N.º ${compra.numeroFactura}`
    : 'Con factura';
}

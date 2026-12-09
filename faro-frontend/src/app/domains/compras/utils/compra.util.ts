import { normalizarNumero } from '../../catalogo/utils/producto.util';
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

const MONTO = /^(\d+)(?:\.(\d{1,2}))?$/;

/**
 * Suma **exacta** de importes escritos por el usuario, en centavos enteros (`bigint`, sin `number` con
 * decimales: como la suma del prorrateo, V1b). Es solo informativa, para comparar con la factura antes de
 * enviar: el total oficial lo calcula el backend. Lo que no es un monto válido no suma. Devuelve el texto con
 * 2 decimales (`"1234.50"`) para el `MonedaPipe`.
 */
export function sumarImportes(importes: readonly string[]): string {
  let centavos = 0n;
  for (const texto of importes) {
    const partes = MONTO.exec(normalizarNumero(texto));
    if (!partes) continue;
    centavos +=
      BigInt(partes[1]) * 100n +
      BigInt((partes[2] ?? '').padEnd(2, '0') || '0');
  }
  const texto = centavos.toString().padStart(3, '0');
  return `${texto.slice(0, -2)}.${texto.slice(-2)}`;
}

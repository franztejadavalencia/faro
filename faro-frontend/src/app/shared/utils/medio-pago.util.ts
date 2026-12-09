/** Medio de pago de un documento (`MEDIOS_PAGO` del backend): el QR del POS es `BANCO` (decisión 180). */
export type MedioPago = 'EFECTIVO' | 'BANCO';

/** Los medios de pago de compras y gastos con su nombre en pantalla. */
export const MEDIOS_PAGO: readonly { codigo: MedioPago; nombre: string }[] = [
  { codigo: 'EFECTIVO', nombre: 'Efectivo' },
  { codigo: 'BANCO', nombre: 'Banco' },
];

export function nombreDeMedioPago(medio: MedioPago): string {
  return MEDIOS_PAGO.find((m) => m.codigo === medio)?.nombre ?? medio;
}

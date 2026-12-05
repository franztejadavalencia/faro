/** Medio de pago de compra, venta y gasto (decisión 180): el QR del POS es `BANCO`. */
export const MEDIOS_PAGO = ['EFECTIVO', 'BANCO'] as const;
export type MedioPago = (typeof MEDIOS_PAGO)[number];

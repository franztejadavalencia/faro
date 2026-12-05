/** Venta del POS o venta manual resumida (spec §4.6). */
export const TIPOS_VENTA = ['POS', 'RESUMEN'] as const;
export type TipoVenta = (typeof TIPOS_VENTA)[number];

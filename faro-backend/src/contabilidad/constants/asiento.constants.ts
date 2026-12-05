/** Tipos de asiento (decisión 35). `MANUAL` queda para la versión completa. */
export const TIPOS_ASIENTO = ['AUTOMATICO', 'REVERSION', 'MANUAL'] as const;
export type TipoAsiento = (typeof TIPOS_ASIENTO)[number];

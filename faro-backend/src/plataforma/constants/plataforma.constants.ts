/** Valuación del inventario (decisión 8): se elige al crear el negocio y queda fija. */
export const METODOS_VALUACION = ['PPP', 'PEPS'] as const;
export type MetodoValuacion = (typeof METODOS_VALUACION)[number];

/** Criterio de prorrateo de los gastos indirectos (spec §5.4, decisión 9). */
export const CRITERIOS_PRORRATEO = [
  'PORCENTAJE_VENTAS',
  'UNIDADES',
  'MANUAL_LINEA',
] as const;
export type CriterioProrrateo = (typeof CRITERIOS_PRORRATEO)[number];

/** Estado de un mes (decisión 39). */
export const ESTADOS_PERIODO = ['ABIERTO', 'CERRADO'] as const;
export type EstadoPeriodo = (typeof ESTADOS_PERIODO)[number];

/**
 * Tipos con correlativo propio por negocio (decisión 37). No se llama
 * `TIPOS_DOCUMENTO` para no confundirlo con el documento de identidad de
 * `persona`.
 */
export const TIPOS_CORRELATIVO = [
  'COMPRA',
  'VENTA',
  'GASTO',
  'AJUSTE_INVENTARIO',
  'ASIENTO',
] as const;
export type TipoCorrelativo = (typeof TIPOS_CORRELATIVO)[number];

/** Regímenes del catálogo sembrado por migración (spec §5.1). */
export const CODIGOS_REGIMEN = ['GENERAL', 'SIMPLIFICADO'] as const;
export type CodigoRegimen = (typeof CODIGOS_REGIMEN)[number];

/** Nombre de la sucursal que crea el registro (D2). */
export const NOMBRE_SUCURSAL_PRINCIPAL = 'Principal';

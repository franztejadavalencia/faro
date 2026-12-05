export const TIPOS_CUENTA = [
  'ACTIVO',
  'PASIVO',
  'PATRIMONIO',
  'INGRESO',
  'COSTO',
  'GASTO',
] as const;
export type TipoCuenta = (typeof TIPOS_CUENTA)[number];

export const NATURALEZAS_CUENTA = ['DEUDORA', 'ACREEDORA'] as const;
export type NaturalezaCuenta = (typeof NATURALEZAS_CUENTA)[number];

/**
 * Identificador de las cuentas que el código usa (architecture.md §4): el código contable
 * (`1.1.4.01`) nunca se escribe fuera de `PLAN_DE_CUENTAS_INICIAL`.
 */
export const CODIGOS_SISTEMA = {
  CAJA: 'CAJA',
  BANCOS: 'BANCOS',
  CREDITO_FISCAL_IVA: 'CREDITO_FISCAL_IVA',
  INVENTARIO: 'INVENTARIO',
  DEBITO_FISCAL_IVA: 'DEBITO_FISCAL_IVA',
  IT_POR_PAGAR: 'IT_POR_PAGAR',
  CAPITAL: 'CAPITAL',
  VENTAS: 'VENTAS',
  SOBRANTES: 'SOBRANTES',
  COSTO_VENTAS: 'COSTO_VENTAS',
  PERDIDAS_INVENTARIO: 'PERDIDAS_INVENTARIO',
  IT_GASTO: 'IT_GASTO',
  /** Agrupadora `5.2.1`: de ella cuelgan las subcuentas de las categorías de gasto. */
  GASTOS_OPERACION: 'GASTOS_OPERACION',
} as const;
export type CodigoSistema =
  (typeof CODIGOS_SISTEMA)[keyof typeof CODIGOS_SISTEMA];

export interface CuentaSemilla {
  codigo: string;
  nombre: string;
  tipo: TipoCuenta;
  usaAuxiliarProducto: boolean;
  codigoSistema: CodigoSistema;
}

/** Naturaleza por tipo: Activo, Costo y Gasto son deudoras; el resto, acreedoras. */
export function naturalezaDe(tipo: TipoCuenta): NaturalezaCuenta {
  return tipo === 'ACTIVO' || tipo === 'COSTO' || tipo === 'GASTO'
    ? 'DEUDORA'
    : 'ACREEDORA';
}

const cuenta = (
  codigo: string,
  nombre: string,
  tipo: TipoCuenta,
  codigoSistema: CodigoSistema,
  usaAuxiliarProducto = false,
): CuentaSemilla => ({
  codigo,
  nombre,
  tipo,
  usaAuxiliarProducto,
  codigoSistema,
});

/**
 * Plan de cuentas semilla (spec §5.8), en el orden de la tabla. Solo las hojas y la agrupadora
 * `5.2.1`; las subcuentas `5.2.1.NN` nacen con cada categoría de gasto. El último argumento es
 * la columna «aux» de la spec.
 */
export const PLAN_DE_CUENTAS_INICIAL: readonly CuentaSemilla[] = [
  cuenta('1.1.1.01', 'Caja', 'ACTIVO', 'CAJA'),
  cuenta(
    '1.1.1.02',
    'Bancos (cobros y pagos por QR o transferencia)',
    'ACTIVO',
    'BANCOS',
  ),
  cuenta('1.1.3.01', 'Crédito fiscal IVA', 'ACTIVO', 'CREDITO_FISCAL_IVA'),
  cuenta('1.1.4.01', 'Inventario de mercaderías', 'ACTIVO', 'INVENTARIO', true),
  cuenta('2.1.3.01', 'Débito fiscal IVA', 'PASIVO', 'DEBITO_FISCAL_IVA'),
  cuenta('2.1.3.02', 'IT por pagar', 'PASIVO', 'IT_POR_PAGAR'),
  cuenta('3.1.1.01', 'Capital', 'PATRIMONIO', 'CAPITAL'),
  cuenta('4.1.1.01', 'Ventas de mercaderías', 'INGRESO', 'VENTAS', true),
  cuenta('4.2.1.01', 'Sobrantes de inventario', 'INGRESO', 'SOBRANTES', true),
  cuenta(
    '5.1.1.01',
    'Costo de mercaderías vendidas',
    'COSTO',
    'COSTO_VENTAS',
    true,
  ),
  cuenta(
    '5.1.2.01',
    'Pérdidas de inventario (mermas, roturas, faltantes)',
    'COSTO',
    'PERDIDAS_INVENTARIO',
    true,
  ),
  cuenta('5.2.1', 'Gastos de operación', 'GASTO', 'GASTOS_OPERACION'),
  cuenta(
    '5.2.2.01',
    'Impuesto a las transacciones (IT)',
    'GASTO',
    'IT_GASTO',
    true,
  ),
];

/** Categorías de gasto que trae cada negocio (spec §5.8, decisión 40). */
export const CATEGORIAS_GASTO_INICIALES = [
  'Alquileres',
  'Sueldos',
  'Servicios básicos',
  'Impuesto régimen simplificado',
  'Otros',
] as const;

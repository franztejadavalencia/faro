import { Decimal } from 'decimal.js';
import type { CodigoSistema } from '../constants/plan-cuentas.constants';

/**
 * Cuenta de una línea construida (`architecture.md` §8): por `codigo_sistema` (nunca por el
 * código contable) o por `id_cuenta` (la subcuenta de una categoría de gasto).
 */
export type CuentaRef = { codigoSistema: CodigoSistema } | { idCuenta: number };

/** Línea de un asiento construido: un solo lado con monto, el otro en 0. */
export interface LineaConstruida {
  cuenta: CuentaRef;
  /** El auxiliar (spec §5.8): solo en las cuentas que lo usan. */
  idProducto: number | null;
  debe: Decimal;
  haber: Decimal;
}

/** Lo que devuelve un constructor puro y recibe `AsientoService.registrar`. */
export interface AsientoConstruido {
  glosa: string;
  lineas: LineaConstruida[];
}

/** Documento de un asiento (decisión 35): una columna por tipo. */
export const TIPOS_ORIGEN_ASIENTO = [
  'COMPRA',
  'VENTA',
  'GASTO',
  'AJUSTE_INVENTARIO',
] as const;
export type TipoOrigenAsiento = (typeof TIPOS_ORIGEN_ASIENTO)[number];

export interface OrigenAsiento {
  tipo: TipoOrigenAsiento;
  id: number;
}

/** Propiedad de `Asiento` que guarda cada tipo de documento. */
export const COLUMNA_ORIGEN = {
  COMPRA: 'idCompra',
  VENTA: 'idVenta',
  GASTO: 'idGasto',
  AJUSTE_INVENTARIO: 'idAjusteInventario',
} as const satisfies Record<TipoOrigenAsiento, string>;

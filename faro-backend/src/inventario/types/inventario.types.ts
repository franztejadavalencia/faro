import type { MetodoValuacion } from '@plataforma/constants/plataforma.constants';
import type { Existencia } from '../entities/existencia.entity';

/** Línea de documento que origina un movimiento del kardex (`ck_kardex_origen`). */
export const TIPOS_ORIGEN_KARDEX = [
  'COMPRA_DETALLE',
  'VENTA_DETALLE',
  'AJUSTE_INVENTARIO_DETALLE',
] as const;
export type TipoOrigenKardex = (typeof TIPOS_ORIGEN_KARDEX)[number];

export interface OrigenKardex {
  tipo: TipoOrigenKardex;
  id: number;
}

/** Propiedad de `KardexMovimiento` (y de `Lote`, salvo la venta) que guarda cada origen. */
export const COLUMNA_ORIGEN_KARDEX = {
  COMPRA_DETALLE: 'idCompraDetalle',
  VENTA_DETALLE: 'idVentaDetalle',
  AJUSTE_INVENTARIO_DETALLE: 'idAjusteInventarioDetalle',
} as const satisfies Record<TipoOrigenKardex, string>;

declare const marcaBloqueadas: unique symbol;

/**
 * Existencias de un documento ya bloqueadas (`FOR UPDATE`, paso 2 de §9), con la fecha de sus
 * movimientos. Solo `InventarioService` las crea: así no se mueve una existencia sin bloquear.
 */
export interface ExistenciasBloqueadas {
  readonly [marcaBloqueadas]: true;
  readonly metodo: MetodoValuacion;
  readonly idSucursal: number;
  /** La del documento o, al anular, la de la decisión 55. */
  readonly fecha: string;
  readonly porProducto: ReadonlyMap<
    number,
    { existencia: Existencia; nombre: string }
  >;
}

/** Lo que arma el bloqueo, antes de marcarlo. */
export type DatosDeBloqueo = Omit<
  ExistenciasBloqueadas,
  typeof marcaBloqueadas
>;

/** Solo para `InventarioService`: marca unas existencias recién bloqueadas. */
export const marcarBloqueadas = (
  datos: DatosDeBloqueo,
): ExistenciasBloqueadas => datos as ExistenciasBloqueadas;

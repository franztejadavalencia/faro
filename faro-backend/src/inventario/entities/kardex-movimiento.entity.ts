import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Decimal } from 'decimal.js';
import { BaseInmutableNegocioEntity } from '@common/entities';
import {
  ColumnaCantidad,
  ColumnaCosto,
  ColumnaMonto,
  JoinColumnCompuesta,
  listaSql,
} from '@common/utils/columnas';
import { Producto } from '@catalogo/entities/producto.entity';
import { CompraDetalle } from '@compras/entities/compra-detalle.entity';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { Sucursal } from '@plataforma/entities/sucursal.entity';
import { VentaDetalle } from '@ventas/entities/venta-detalle.entity';
import { TIPOS_KARDEX, TipoKardex } from '../constants/inventario.constants';
import { AjusteInventarioDetalle } from './ajuste-inventario-detalle.entity';
import { Lote } from './lote.entity';

/**
 * Movimiento del kardex (§7 Inventario), de solo inserción: una fila por movimiento **y por lote
 * consumido**, con el saldo después del movimiento. La anulación agrega un movimiento por cada
 * uno del original (`id_kardex_movimiento_revertido`), así repone los lotes exactos.
 */
@Entity('kardex_movimiento')
@Index('uq_kardex_movimiento_negocio', ['idKardexMovimiento', 'idNegocio'], {
  unique: true,
})
@Index('uq_kardex_revertido', ['idKardexMovimientoRevertido'], {
  unique: true,
  where: '"id_kardex_movimiento_revertido" IS NOT NULL',
})
@Index('ix_kardex_producto', [
  'idProducto',
  'idSucursal',
  'fecha',
  'idKardexMovimiento',
])
@Check('ck_kardex_tipo', `"tipo" IN (${listaSql(TIPOS_KARDEX)})`)
@Check(
  'ck_kardex_origen',
  `num_nonnulls("id_compra_detalle", "id_venta_detalle", "id_ajuste_inventario_detalle") = 1`,
)
@Check(
  'ck_kardex_montos',
  `"cantidad" > 0 AND "costo_unitario" >= 0 AND "valor" >= 0 AND "saldo_cantidad" >= 0 AND "saldo_valor" >= 0`,
)
@Check('ck_kardex_saldo_cero', `"saldo_cantidad" > 0 OR "saldo_valor" = 0`)
export class KardexMovimiento extends BaseInmutableNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_kardex_movimiento',
    primaryKeyConstraintName: 'pk_kardex_movimiento',
  })
  idKardexMovimiento!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_kardex_movimiento_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_producto', type: 'integer' })
  idProducto!: number;

  @ManyToOne(() => Producto)
  @JoinColumnCompuesta('fk_kardex_movimiento_producto', {
    id_producto: 'idProducto',
    id_negocio: 'idNegocio',
  })
  producto?: Producto;

  @Column({ name: 'id_sucursal', type: 'integer' })
  idSucursal!: number;

  @ManyToOne(() => Sucursal)
  @JoinColumnCompuesta('fk_kardex_movimiento_sucursal', {
    id_sucursal: 'idSucursal',
    id_negocio: 'idNegocio',
  })
  sucursal?: Sucursal;

  /** Fecha de negocio; dentro del día ordena el id (decisión 54). */
  @Column({ type: 'date' })
  fecha!: string;

  @Column({ type: 'varchar', length: 7 })
  tipo!: TipoKardex;

  @Column({ name: 'id_compra_detalle', type: 'integer', nullable: true })
  idCompraDetalle!: number | null;

  @ManyToOne(() => CompraDetalle, { nullable: true })
  @JoinColumnCompuesta('fk_kardex_movimiento_compra_detalle', {
    id_compra_detalle: 'idCompraDetalle',
    id_negocio: 'idNegocio',
  })
  compraDetalle?: CompraDetalle | null;

  @Column({ name: 'id_venta_detalle', type: 'integer', nullable: true })
  idVentaDetalle!: number | null;

  @ManyToOne(() => VentaDetalle, { nullable: true })
  @JoinColumnCompuesta('fk_kardex_movimiento_venta_detalle', {
    id_venta_detalle: 'idVentaDetalle',
    id_negocio: 'idNegocio',
  })
  ventaDetalle?: VentaDetalle | null;

  @Column({
    name: 'id_ajuste_inventario_detalle',
    type: 'integer',
    nullable: true,
  })
  idAjusteInventarioDetalle!: number | null;

  @ManyToOne(() => AjusteInventarioDetalle, { nullable: true })
  @JoinColumnCompuesta('fk_kardex_movimiento_ajuste_inventario_detalle', {
    id_ajuste_inventario_detalle: 'idAjusteInventarioDetalle',
    id_negocio: 'idNegocio',
  })
  ajusteInventarioDetalle?: AjusteInventarioDetalle | null;

  /** PEPS: el lote consumido o creado, del mismo producto y sucursal. */
  @Column({ name: 'id_lote', type: 'integer', nullable: true })
  idLote!: number | null;

  @ManyToOne(() => Lote, { nullable: true })
  @JoinColumnCompuesta('fk_kardex_movimiento_lote', {
    id_lote: 'idLote',
    id_negocio: 'idNegocio',
    id_producto: 'idProducto',
    id_sucursal: 'idSucursal',
  })
  lote?: Lote | null;

  @Column({
    name: 'id_kardex_movimiento_revertido',
    type: 'integer',
    nullable: true,
  })
  idKardexMovimientoRevertido!: number | null;

  @ManyToOne(() => KardexMovimiento, { nullable: true })
  @JoinColumnCompuesta('fk_kardex_movimiento_revertido', {
    id_kardex_movimiento_revertido: 'idKardexMovimiento',
    id_negocio: 'idNegocio',
  })
  movimientoRevertido?: KardexMovimiento | null;

  @ColumnaCantidad('cantidad')
  cantidad!: Decimal;

  @ColumnaCosto('costo_unitario')
  costoUnitario!: Decimal;

  @ColumnaMonto('valor')
  valor!: Decimal;

  @ColumnaCantidad('saldo_cantidad')
  saldoCantidad!: Decimal;

  @ColumnaMonto('saldo_valor')
  saldoValor!: Decimal;
}

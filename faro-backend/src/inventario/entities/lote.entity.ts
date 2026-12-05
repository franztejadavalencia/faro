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
import { BaseNegocioEntity } from '@common/entities';
import {
  ColumnaCantidad,
  ColumnaCosto,
  ColumnaMonto,
  JoinColumnCompuesta,
} from '@common/utils/columnas';
import { Producto } from '@catalogo/entities/producto.entity';
import { CompraDetalle } from '@compras/entities/compra-detalle.entity';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { Sucursal } from '@plataforma/entities/sucursal.entity';
import { AjusteInventarioDetalle } from './ajuste-inventario-detalle.entity';

/**
 * Capa de valoración PEPS (§7 Inventario): no es un lote de trazabilidad. El saldo cambia; la
 * entrada que lo originó es una línea de compra o de ajuste. `uq_lote_referencia` es el destino de
 * la FK de `kardex_movimiento`: un movimiento no consume el lote de otro producto o sucursal.
 */
@Entity('lote')
@Index('uq_lote_negocio', ['idLote', 'idNegocio'], { unique: true })
@Index(
  'uq_lote_referencia',
  ['idLote', 'idNegocio', 'idProducto', 'idSucursal'],
  { unique: true },
)
@Index('ix_lote_consumo', ['idProducto', 'idSucursal', 'fecha', 'idLote'], {
  where: '"cantidad_saldo" > 0',
})
@Check(
  'ck_lote_origen',
  `num_nonnulls("id_compra_detalle", "id_ajuste_inventario_detalle") = 1`,
)
@Check('ck_lote_cantidad_inicial', `"cantidad_inicial" > 0`)
@Check('ck_lote_costo_unitario', `"costo_unitario" >= 0`)
@Check('ck_lote_valor_inicial', `"valor_inicial" >= 0`)
@Check(
  'ck_lote_cantidad_saldo',
  `"cantidad_saldo" BETWEEN 0 AND "cantidad_inicial"`,
)
@Check('ck_lote_valor_saldo', `"valor_saldo" BETWEEN 0 AND "valor_inicial"`)
@Check('ck_lote_cero', `"cantidad_saldo" > 0 OR "valor_saldo" = 0`)
export class Lote extends BaseNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_lote',
    primaryKeyConstraintName: 'pk_lote',
  })
  idLote!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_lote_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_producto', type: 'integer' })
  idProducto!: number;

  @ManyToOne(() => Producto)
  @JoinColumnCompuesta('fk_lote_producto', {
    id_producto: 'idProducto',
    id_negocio: 'idNegocio',
  })
  producto?: Producto;

  @Column({ name: 'id_sucursal', type: 'integer' })
  idSucursal!: number;

  @ManyToOne(() => Sucursal)
  @JoinColumnCompuesta('fk_lote_sucursal', {
    id_sucursal: 'idSucursal',
    id_negocio: 'idNegocio',
  })
  sucursal?: Sucursal;

  /** La de la entrada: ordena el consumo. */
  @Column({ type: 'date' })
  fecha!: string;

  @Column({ name: 'id_compra_detalle', type: 'integer', nullable: true })
  idCompraDetalle!: number | null;

  @ManyToOne(() => CompraDetalle, { nullable: true })
  @JoinColumnCompuesta('fk_lote_compra_detalle', {
    id_compra_detalle: 'idCompraDetalle',
    id_negocio: 'idNegocio',
  })
  compraDetalle?: CompraDetalle | null;

  @Column({
    name: 'id_ajuste_inventario_detalle',
    type: 'integer',
    nullable: true,
  })
  idAjusteInventarioDetalle!: number | null;

  @ManyToOne(() => AjusteInventarioDetalle, { nullable: true })
  @JoinColumnCompuesta('fk_lote_ajuste_inventario_detalle', {
    id_ajuste_inventario_detalle: 'idAjusteInventarioDetalle',
    id_negocio: 'idNegocio',
  })
  ajusteInventarioDetalle?: AjusteInventarioDetalle | null;

  @ColumnaCantidad('cantidad_inicial')
  cantidadInicial!: Decimal;

  @ColumnaCosto('costo_unitario')
  costoUnitario!: Decimal;

  /** El valor exacto que entró (decisión 180). */
  @ColumnaMonto('valor_inicial')
  valorInicial!: Decimal;

  @ColumnaCantidad('cantidad_saldo')
  cantidadSaldo!: Decimal;

  @ColumnaMonto('valor_saldo')
  valorSaldo!: Decimal;
}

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
} from '@common/utils/columnas';
import { Producto } from '@catalogo/entities/producto.entity';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { Compra } from './compra.entity';

/** Línea de una compra (solo inserción). `costo_unitario` = `round(neto / cantidad, 4)`. */
@Entity('compra_detalle')
@Index('uq_compra_detalle_producto', ['idCompra', 'idProducto'], {
  unique: true,
})
@Index('uq_compra_detalle_negocio', ['idCompraDetalle', 'idNegocio'], {
  unique: true,
})
@Check('ck_compra_detalle_cantidad', `"cantidad" > 0`)
@Check(
  'ck_compra_detalle_montos',
  `"precio_unitario" >= 0 AND "bruto" >= 0 AND "iva" >= 0 AND "neto" >= 0 AND "costo_unitario" >= 0`,
)
@Check('ck_compra_detalle_descuento', `"descuento" = 0`)
@Check('ck_compra_detalle_neto', `"neto" = "bruto" - "descuento" - "iva"`)
export class CompraDetalle extends BaseInmutableNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_compra_detalle',
    primaryKeyConstraintName: 'pk_compra_detalle',
  })
  idCompraDetalle!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_compra_detalle_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_compra', type: 'integer' })
  idCompra!: number;

  @ManyToOne(() => Compra)
  @JoinColumnCompuesta('fk_compra_detalle_compra', {
    id_compra: 'idCompra',
    id_negocio: 'idNegocio',
  })
  compra?: Compra;

  @Column({ name: 'id_producto', type: 'integer' })
  idProducto!: number;

  @ManyToOne(() => Producto)
  @JoinColumnCompuesta('fk_compra_detalle_producto', {
    id_producto: 'idProducto',
    id_negocio: 'idNegocio',
  })
  producto?: Producto;

  @ColumnaCantidad('cantidad')
  cantidad!: Decimal;

  /** Lo pagado por unidad (spec §4.5). */
  @ColumnaCosto('precio_unitario')
  precioUnitario!: Decimal;

  @ColumnaMonto('bruto')
  bruto!: Decimal;

  @ColumnaMonto('descuento')
  descuento!: Decimal;

  @ColumnaMonto('iva')
  iva!: Decimal;

  @ColumnaMonto('neto')
  neto!: Decimal;

  /** Lo que entra al kardex. */
  @ColumnaCosto('costo_unitario')
  costoUnitario!: Decimal;
}

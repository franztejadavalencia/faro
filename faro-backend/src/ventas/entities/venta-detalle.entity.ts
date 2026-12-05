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
import { Venta } from './venta.entity';

/** Línea de una venta (solo inserción): `neto` = VN_i y `costo` = CV_i (spec §5.3). */
@Entity('venta_detalle')
@Index('uq_venta_detalle_producto', ['idVenta', 'idProducto'], {
  unique: true,
})
@Index('uq_venta_detalle_negocio', ['idVentaDetalle', 'idNegocio'], {
  unique: true,
})
@Check('ck_venta_detalle_cantidad', `"cantidad" > 0`)
@Check(
  'ck_venta_detalle_montos',
  `"precio_unitario" >= 0 AND "bruto" >= 0 AND "iva" >= 0 AND "it" >= 0 AND "neto" >= 0 AND "costo" >= 0`,
)
@Check('ck_venta_detalle_descuento', `"descuento" = 0`)
@Check('ck_venta_detalle_neto', `"neto" = "bruto" - "descuento" - "iva" - "it"`)
export class VentaDetalle extends BaseInmutableNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_venta_detalle',
    primaryKeyConstraintName: 'pk_venta_detalle',
  })
  idVentaDetalle!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_venta_detalle_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_venta', type: 'integer' })
  idVenta!: number;

  @ManyToOne(() => Venta)
  @JoinColumnCompuesta('fk_venta_detalle_venta', {
    id_venta: 'idVenta',
    id_negocio: 'idNegocio',
  })
  venta?: Venta;

  @Column({ name: 'id_producto', type: 'integer' })
  idProducto!: number;

  @ManyToOne(() => Producto)
  @JoinColumnCompuesta('fk_venta_detalle_producto', {
    id_producto: 'idProducto',
    id_negocio: 'idNegocio',
  })
  producto?: Producto;

  /** Las unidades del prorrateo (spec §5.4). */
  @ColumnaCantidad('cantidad')
  cantidad!: Decimal;

  @ColumnaCosto('precio_unitario')
  precioUnitario!: Decimal;

  @ColumnaMonto('bruto')
  bruto!: Decimal;

  @ColumnaMonto('descuento')
  descuento!: Decimal;

  @ColumnaMonto('iva')
  iva!: Decimal;

  @ColumnaMonto('it')
  it!: Decimal;

  @ColumnaMonto('neto')
  neto!: Decimal;

  @ColumnaMonto('costo')
  costo!: Decimal;
}

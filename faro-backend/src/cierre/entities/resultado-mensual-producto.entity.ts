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
  ColumnaMonto,
  JoinColumnCompuesta,
} from '@common/utils/columnas';
import { Linea } from '@catalogo/entities/linea.entity';
import { Producto } from '@catalogo/entities/producto.entity';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { Periodo } from '@plataforma/entities/periodo.entity';

/**
 * El estado de resultados de un producto en un mes cerrado (decisión 176, spec §5.3 a §5.5), con la
 * línea **al cerrar**. Lo leen el ranking (D14) y la evolución mensual (D15). La reapertura lo borra.
 */
@Entity('resultado_mensual_producto')
@Index('uq_resultado_producto', ['idPeriodo', 'idProducto'], { unique: true })
@Index('ix_resultado_producto', ['idNegocio', 'idProducto'])
@Check('ck_resultado_producto_unidades', `"unidades" >= 0`)
@Check('ck_resultado_producto_gasto', `"gasto_asignado" >= 0`)
@Check(
  'ck_resultado_producto_margen',
  `"margen_contribucion" = "venta_neta" - "costo_venta" - "perdida_inventario"`,
)
@Check(
  'ck_resultado_producto_utilidad',
  `"utilidad_neta" = "margen_contribucion" - "gasto_asignado"`,
)
export class ResultadoMensualProducto extends BaseInmutableNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_resultado_mensual_producto',
    primaryKeyConstraintName: 'pk_resultado_mensual_producto',
  })
  idResultadoMensualProducto!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_resultado_producto_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_periodo', type: 'integer' })
  idPeriodo!: number;

  @ManyToOne(() => Periodo)
  @JoinColumnCompuesta('fk_resultado_producto_periodo', {
    id_periodo: 'idPeriodo',
    id_negocio: 'idNegocio',
  })
  periodo?: Periodo;

  @Column({ name: 'id_producto', type: 'integer' })
  idProducto!: number;

  @ManyToOne(() => Producto)
  @JoinColumnCompuesta('fk_resultado_producto_producto', {
    id_producto: 'idProducto',
    id_negocio: 'idNegocio',
  })
  producto?: Producto;

  /** La línea del producto al cerrar (decisión 176). */
  @Column({ name: 'id_linea', type: 'integer' })
  idLinea!: number;

  @ManyToOne(() => Linea)
  @JoinColumnCompuesta('fk_resultado_producto_linea', {
    id_linea: 'idLinea',
    id_negocio: 'idNegocio',
  })
  linea?: Linea;

  @ColumnaCantidad('unidades')
  unidades!: Decimal;

  @ColumnaMonto('venta_neta')
  ventaNeta!: Decimal;

  @ColumnaMonto('costo_venta')
  costoVenta!: Decimal;

  /** Pérdidas − sobrantes; puede ser negativa. */
  @ColumnaMonto('perdida_inventario')
  perdidaInventario!: Decimal;

  @ColumnaMonto('margen_contribucion')
  margenContribucion!: Decimal;

  @ColumnaMonto('gasto_asignado')
  gastoAsignado!: Decimal;

  @ColumnaMonto('utilidad_neta')
  utilidadNeta!: Decimal;
}

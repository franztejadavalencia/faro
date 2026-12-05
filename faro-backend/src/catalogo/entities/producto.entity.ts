import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { BaseNegocioEntity } from '@common/entities';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { decimalTransformer } from '@common/utils/decimal.transformer';
import { Decimal } from 'decimal.js';
import { Linea } from './linea.entity';

export const UNIDADES_PRODUCTO = [
  'UNIDAD',
  'KILOGRAMO',
  'LITRO',
  'METRO',
] as const;
export type UnidadProducto = (typeof UNIDADES_PRODUCTO)[number];

/**
 * Producto del catálogo (spec §4.4). `precio_venta` es el precio al público, impuestos incluidos;
 * el producto no guarda costos (nacen con `existencia` y el kardex). `uq_producto_codigo` es de
 * expresión (`lower(codigo)`, solo activos): vive en la migración.
 */
@Entity('producto')
@Index('uq_producto_negocio', ['idProducto', 'idNegocio'], { unique: true })
@Index('uq_producto_codigo', { synchronize: false })
@Index('ix_producto_linea', ['idNegocio', 'idLinea'])
@Check(
  'ck_producto_unidad',
  `"unidad" IN ('UNIDAD', 'KILOGRAMO', 'LITRO', 'METRO')`,
)
@Check('ck_producto_precio_venta', `"precio_venta" >= 0`)
@Check('ck_producto_stock_minimo', `"stock_minimo" >= 0`)
export class Producto extends BaseNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_producto',
    primaryKeyConstraintName: 'pk_producto',
  })
  idProducto!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_producto_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_linea', type: 'integer' })
  idLinea!: number;

  @ManyToOne(() => Linea)
  @JoinColumn([
    {
      name: 'id_linea',
      referencedColumnName: 'idLinea',
      foreignKeyConstraintName: 'fk_producto_linea',
    },
    {
      name: 'id_negocio',
      referencedColumnName: 'idNegocio',
      foreignKeyConstraintName: 'fk_producto_linea',
    },
  ])
  linea?: Linea;

  @Column({ type: 'varchar', length: 30 })
  codigo!: string;

  @Column({ type: 'varchar', length: 150 })
  nombre!: string;

  @Column({ type: 'varchar', length: 10, default: 'UNIDAD' })
  unidad!: UnidadProducto;

  @Column({
    name: 'precio_venta',
    type: 'numeric',
    precision: 14,
    scale: 2,
    transformer: decimalTransformer,
  })
  precioVenta!: Decimal;

  @Column({
    name: 'stock_minimo',
    type: 'numeric',
    precision: 12,
    scale: 3,
    default: 0,
    transformer: decimalTransformer,
  })
  stockMinimo!: Decimal;
}

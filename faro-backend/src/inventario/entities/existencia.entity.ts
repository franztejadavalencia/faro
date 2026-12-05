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
import { Negocio } from '@plataforma/entities/negocio.entity';
import { Sucursal } from '@plataforma/entities/sucursal.entity';

/**
 * Saldo de un producto en una sucursal (§7 Inventario). Se crea a demanda en el primer movimiento
 * y se bloquea al registrar (§9). Sin stock no queda valor, y el promedio es derivado (decisiones
 * 29 y 179): las dos reglas están en la base.
 */
@Entity('existencia')
@Index('uq_existencia', ['idProducto', 'idSucursal'], { unique: true })
@Index('uq_existencia_negocio', ['idExistencia', 'idNegocio'], { unique: true })
@Index('ix_existencia_sucursal', ['idNegocio', 'idSucursal'])
@Check('ck_existencia_cantidad', `"cantidad" >= 0`)
@Check('ck_existencia_valor', `"valor" >= 0`)
@Check('ck_existencia_costo_promedio', `"costo_promedio" >= 0`)
@Check('ck_existencia_cero', `"cantidad" > 0 OR "valor" = 0`)
@Check(
  'ck_existencia_promedio',
  `"cantidad" = 0 OR "costo_promedio" = round("valor" / "cantidad", 4)`,
)
export class Existencia extends BaseNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_existencia',
    primaryKeyConstraintName: 'pk_existencia',
  })
  idExistencia!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_existencia_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_producto', type: 'integer' })
  idProducto!: number;

  @ManyToOne(() => Producto)
  @JoinColumnCompuesta('fk_existencia_producto', {
    id_producto: 'idProducto',
    id_negocio: 'idNegocio',
  })
  producto?: Producto;

  @Column({ name: 'id_sucursal', type: 'integer' })
  idSucursal!: number;

  @ManyToOne(() => Sucursal)
  @JoinColumnCompuesta('fk_existencia_sucursal', {
    id_sucursal: 'idSucursal',
    id_negocio: 'idNegocio',
  })
  sucursal?: Sucursal;

  @ColumnaCantidad('cantidad', { default: 0 })
  cantidad!: Decimal;

  @ColumnaMonto('valor', { default: 0 })
  valor!: Decimal;

  @ColumnaCosto('costo_promedio', { default: 0 })
  costoPromedio!: Decimal;

  /** Regla de orden de fechas (decisión 54). */
  @Column({ name: 'fecha_ultimo_movimiento', type: 'date', nullable: true })
  fechaUltimoMovimiento!: string | null;
}

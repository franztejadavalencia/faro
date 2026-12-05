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
import { SignoAjuste } from '../constants/inventario.constants';
import { AjusteInventario } from './ajuste-inventario.entity';

/** Línea de un ajuste (solo inserción). `valor` es el monto del asiento (decisión 29). */
@Entity('ajuste_inventario_detalle')
@Index(
  'uq_ajuste_inventario_detalle_producto',
  ['idAjusteInventario', 'idProducto'],
  { unique: true },
)
@Index(
  'uq_ajuste_inventario_detalle_negocio',
  ['idAjusteInventarioDetalle', 'idNegocio'],
  { unique: true },
)
@Check('ck_ajuste_inventario_detalle_signo', `"signo" IN (1, -1)`)
@Check('ck_ajuste_inventario_detalle_cantidad', `"cantidad" > 0`)
@Check('ck_ajuste_inventario_detalle_costo', `"costo_unitario" >= 0`)
@Check('ck_ajuste_inventario_detalle_valor', `"valor" >= 0`)
export class AjusteInventarioDetalle extends BaseInmutableNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_ajuste_inventario_detalle',
    primaryKeyConstraintName: 'pk_ajuste_inventario_detalle',
  })
  idAjusteInventarioDetalle!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_ajuste_inventario_detalle_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_ajuste_inventario', type: 'integer' })
  idAjusteInventario!: number;

  @ManyToOne(() => AjusteInventario)
  @JoinColumnCompuesta('fk_ajuste_inventario_detalle_ajuste', {
    id_ajuste_inventario: 'idAjusteInventario',
    id_negocio: 'idNegocio',
  })
  ajusteInventario?: AjusteInventario;

  @Column({ name: 'id_producto', type: 'integer' })
  idProducto!: number;

  @ManyToOne(() => Producto)
  @JoinColumnCompuesta('fk_ajuste_inventario_detalle_producto', {
    id_producto: 'idProducto',
    id_negocio: 'idNegocio',
  })
  producto?: Producto;

  @Column({ type: 'smallint' })
  signo!: SignoAjuste;

  @ColumnaCantidad('cantidad')
  cantidad!: Decimal;

  @ColumnaCosto('costo_unitario')
  costoUnitario!: Decimal;

  @ColumnaMonto('valor')
  valor!: Decimal;
}

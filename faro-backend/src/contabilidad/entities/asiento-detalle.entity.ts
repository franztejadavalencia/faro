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
import { ColumnaMonto, JoinColumnCompuesta } from '@common/utils/columnas';
import { Producto } from '@catalogo/entities/producto.entity';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { Asiento } from './asiento.entity';
import { Cuenta } from './cuenta.entity';

/**
 * Línea de asiento (solo inserción). La FK a `cuenta` lleva `usa_auxiliar_producto` (decisión
 * 169), así el `CHECK` del auxiliar sabe si la cuenta exige producto (spec §5.8).
 */
@Entity('asiento_detalle')
@Index('ix_asiento_detalle_asiento', ['idAsiento'])
@Index('ix_asiento_detalle_cuenta', ['idNegocio', 'idCuenta', 'idProducto'])
@Check(
  'ck_asiento_detalle_monto',
  `("debe" > 0 AND "haber" = 0) OR ("haber" > 0 AND "debe" = 0)`,
)
@Check(
  'ck_asiento_detalle_auxiliar',
  `"usa_auxiliar_producto" = ("id_producto" IS NOT NULL)`,
)
export class AsientoDetalle extends BaseInmutableNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_asiento_detalle',
    primaryKeyConstraintName: 'pk_asiento_detalle',
  })
  idAsientoDetalle!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_asiento_detalle_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_asiento', type: 'integer' })
  idAsiento!: number;

  @ManyToOne(() => Asiento)
  @JoinColumnCompuesta('fk_asiento_detalle_asiento', {
    id_asiento: 'idAsiento',
    id_negocio: 'idNegocio',
  })
  asiento?: Asiento;

  @Column({ name: 'id_cuenta', type: 'integer' })
  idCuenta!: number;

  /** Copia de la cuenta, garantizada por la FK. */
  @Column({ name: 'usa_auxiliar_producto', type: 'boolean' })
  usaAuxiliarProducto!: boolean;

  @ManyToOne(() => Cuenta)
  @JoinColumnCompuesta('fk_asiento_detalle_cuenta', {
    id_cuenta: 'idCuenta',
    id_negocio: 'idNegocio',
    usa_auxiliar_producto: 'usaAuxiliarProducto',
  })
  cuenta?: Cuenta;

  /** El auxiliar (spec §5.8). */
  @Column({ name: 'id_producto', type: 'integer', nullable: true })
  idProducto!: number | null;

  @ManyToOne(() => Producto, { nullable: true })
  @JoinColumnCompuesta('fk_asiento_detalle_producto', {
    id_producto: 'idProducto',
    id_negocio: 'idNegocio',
  })
  producto?: Producto | null;

  @ColumnaMonto('debe', { default: 0 })
  debe!: Decimal;

  @ColumnaMonto('haber', { default: 0 })
  haber!: Decimal;
}

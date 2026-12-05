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
import {
  NATURALEZAS_CUENTA,
  NaturalezaCuenta,
  TIPOS_CUENTA,
  TipoCuenta,
} from '../constants/plan-cuentas.constants';

const lista = (valores: readonly string[]) =>
  valores.map((v) => `'${v}'`).join(', ');

/**
 * Cuenta del plan de cuentas de un negocio (spec §5.8). La siembra el registro; el código
 * contable (`1.1.4.01`) vive solo en esa seed y el código usa `codigo_sistema` (architecture.md
 * §4). Los `CHECK` y el trigger de los asientos son de D3.
 */
@Entity('cuenta')
/**
 * Destino de la FK de `asiento_detalle` (decisión 169, D5): la línea y su cuenta son del mismo
 * negocio y la línea copia `usa_auxiliar_producto`, que así no cambia en una cuenta con movimientos.
 */
@Index(
  'uq_cuenta_referencia',
  ['idCuenta', 'idNegocio', 'usaAuxiliarProducto'],
  { unique: true },
)
@Index('uq_cuenta_codigo', ['idNegocio', 'codigo'], { unique: true })
@Index('uq_cuenta_codigo_sistema', ['idNegocio', 'codigoSistema'], {
  unique: true,
  where: '"codigo_sistema" IS NOT NULL',
})
@Check('ck_cuenta_tipo', `"tipo" IN (${lista(TIPOS_CUENTA)})`)
@Check('ck_cuenta_naturaleza', `"naturaleza" IN (${lista(NATURALEZAS_CUENTA)})`)
export class Cuenta extends BaseNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_cuenta',
    primaryKeyConstraintName: 'pk_cuenta',
  })
  idCuenta!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_cuenta_negocio',
  })
  negocio?: Negocio;

  @Column({ type: 'varchar', length: 20 })
  codigo!: string;

  @Column({ type: 'varchar', length: 150 })
  nombre!: string;

  @Column({ type: 'varchar', length: 15 })
  tipo!: TipoCuenta;

  @Column({ type: 'varchar', length: 10 })
  naturaleza!: NaturalezaCuenta;

  /** Las líneas de asiento de esta cuenta llevan el producto (spec §5.8, «aux»). */
  @Column({ name: 'usa_auxiliar_producto', type: 'boolean', default: false })
  usaAuxiliarProducto!: boolean;

  @Column({
    name: 'codigo_sistema',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  codigoSistema!: string | null;

  @Column({ name: 'id_cuenta_padre', type: 'integer', nullable: true })
  idCuentaPadre!: number | null;

  @ManyToOne(() => Cuenta, { nullable: true })
  @JoinColumn({
    name: 'id_cuenta_padre',
    foreignKeyConstraintName: 'fk_cuenta_padre',
  })
  padre?: Cuenta | null;
}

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
  ColumnaMonto,
  JoinColumnCompuesta,
  listaSql,
} from '@common/utils/columnas';
import {
  CRITERIOS_PRORRATEO,
  CriterioProrrateo,
} from '@plataforma/constants/plataforma.constants';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { Periodo } from '@plataforma/entities/periodo.entity';

/**
 * La foto de un mes cerrado (decisión 176): el criterio de prorrateo usado, G y lo que quedó sin
 * asignar (spec §5.4). Una por periodo. No se edita; la reapertura la borra (decisión 39), por eso
 * no lleva el trigger de solo inserción.
 */
@Entity('resultado_mensual')
@Index('uq_resultado_mensual_periodo', ['idPeriodo'], { unique: true })
@Check(
  'ck_resultado_mensual_criterio',
  `"criterio_prorrateo" IN (${listaSql(CRITERIOS_PRORRATEO)})`,
)
@Check(
  'ck_resultado_mensual_gasto',
  `"gasto_total" >= 0 AND "gasto_sin_asignar" >= 0 AND "gasto_sin_asignar" <= "gasto_total"`,
)
export class ResultadoMensual extends BaseInmutableNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_resultado_mensual',
    primaryKeyConstraintName: 'pk_resultado_mensual',
  })
  idResultadoMensual!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_resultado_mensual_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_periodo', type: 'integer' })
  idPeriodo!: number;

  @ManyToOne(() => Periodo)
  @JoinColumnCompuesta('fk_resultado_mensual_periodo', {
    id_periodo: 'idPeriodo',
    id_negocio: 'idNegocio',
  })
  periodo?: Periodo;

  @Column({ name: 'criterio_prorrateo', type: 'varchar', length: 20 })
  criterioProrrateo!: CriterioProrrateo;

  /** G: Σ de las subcuentas de gastos de operación del mes. */
  @ColumnaMonto('gasto_total')
  gastoTotal!: Decimal;

  /** La parte de G que no se repartió (mes o línea sin ventas, decisión 217). */
  @ColumnaMonto('gasto_sin_asignar')
  gastoSinAsignar!: Decimal;
}

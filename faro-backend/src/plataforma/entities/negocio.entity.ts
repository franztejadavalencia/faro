import { Check, Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { BaseEntity } from '@common/entities';
import type {
  CriterioProrrateo,
  MetodoValuacion,
} from '../constants/plataforma.constants';

export const ESTADOS_NEGOCIO = ['ACTIVO', 'SUSPENDIDO'] as const;
export type EstadoNegocio = (typeof ESTADOS_NEGOCIO)[number];

/**
 * El negocio (tenant). No hereda de `BaseNegocioEntity`: es el propio negocio.
 *
 * `metodo_valuacion` (decisión 8) y `fecha_inicio` (decisión 59) son **fijos**:
 * ningún DTO ni método los cambia después del registro (D2).
 */
@Entity('negocio')
@Check('ck_negocio_estado', `"estado" IN ('ACTIVO', 'SUSPENDIDO')`)
@Check('ck_negocio_metodo_valuacion', `"metodo_valuacion" IN ('PPP', 'PEPS')`)
@Check(
  'ck_negocio_criterio_prorrateo',
  `"criterio_prorrateo" IN ('PORCENTAJE_VENTAS', 'UNIDADES', 'MANUAL_LINEA')`,
)
@Check('ck_negocio_fecha_inicio_dia_1', `EXTRACT(day FROM "fecha_inicio") = 1`)
export class Negocio extends BaseEntity {
  @PrimaryGeneratedColumn({
    name: 'id_negocio',
    primaryKeyConstraintName: 'pk_negocio',
  })
  idNegocio!: number;

  @Column({ type: 'varchar', length: 200 })
  nombre!: string;

  /** NIT opcional; no es único en la plataforma (D1, supuesto 3). */
  @Column({ type: 'varchar', length: 20, nullable: true })
  nit!: string | null;

  /** `SUSPENDIDO` bloquea el acceso de todos sus usuarios (decisión 30). */
  @Column({ type: 'varchar', length: 20, default: 'ACTIVO' })
  estado!: EstadoNegocio;

  @Column({ name: 'metodo_valuacion', type: 'varchar', length: 10 })
  metodoValuacion!: MetodoValuacion;

  @Column({
    name: 'criterio_prorrateo',
    type: 'varchar',
    length: 20,
    default: 'PORCENTAJE_VENTAS',
  })
  criterioProrrateo!: CriterioProrrateo;

  /** Día 1 del mes en que empieza a usar FARO (`AAAA-MM-DD`). */
  @Column({ name: 'fecha_inicio', type: 'date' })
  fechaInicio!: string;
}

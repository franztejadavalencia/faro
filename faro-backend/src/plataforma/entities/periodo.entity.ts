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
import type { EstadoPeriodo } from '../constants/plataforma.constants';
import { Negocio } from './negocio.entity';

/**
 * Mes calendario de un negocio (decisiones 39 y 59). Se crea a demanda con
 * `INSERT … ON CONFLICT (id_negocio, anio, mes) DO NOTHING`
 * (`PeriodoService.asegurarAbierto`), por eso `uq_periodo_mes` no es parcial.
 * El cierre y la reapertura (D11) llenan sus columnas.
 */
@Entity('periodo')
/** Destino de las FK compuestas del núcleo (decisión 169, D5). */
@Index('uq_periodo_negocio', ['idPeriodo', 'idNegocio'], { unique: true })
@Index('uq_periodo_mes', ['idNegocio', 'anio', 'mes'], { unique: true })
@Check('ck_periodo_mes', `"mes" BETWEEN 1 AND 12`)
@Check('ck_periodo_estado', `"estado" IN ('ABIERTO', 'CERRADO')`)
@Check(
  'ck_periodo_cierre',
  `"estado" = 'ABIERTO' OR "fecha_cierre" IS NOT NULL`,
)
export class Periodo extends BaseNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_periodo',
    primaryKeyConstraintName: 'pk_periodo',
  })
  idPeriodo!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_periodo_negocio',
  })
  negocio?: Negocio;

  @Column({ type: 'smallint' })
  anio!: number;

  @Column({ type: 'smallint' })
  mes!: number;

  @Column({ type: 'varchar', length: 10, default: 'ABIERTO' })
  estado!: EstadoPeriodo;

  @Column({ name: 'fecha_cierre', type: 'timestamptz', nullable: true })
  fechaCierre!: Date | null;

  @Column({ name: 'usuario_cierre', type: 'integer', nullable: true })
  usuarioCierre!: number | null;

  @Column({ name: 'fecha_reapertura', type: 'timestamptz', nullable: true })
  fechaReapertura!: Date | null;

  @Column({ name: 'usuario_reapertura', type: 'integer', nullable: true })
  usuarioReapertura!: number | null;

  @Column({
    name: 'motivo_reapertura',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  motivoReapertura!: string | null;
}

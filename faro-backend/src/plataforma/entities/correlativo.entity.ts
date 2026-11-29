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
import type { TipoCorrelativo } from '../constants/plataforma.constants';
import { Negocio } from './negocio.entity';

/**
 * Último número usado por tipo de documento y negocio (decisión 37),
 * continuo, sin reinicio por año. Se toma con un `upsert` que bloquea la fila
 * hasta el fin de la transacción del documento (`CorrelativoService.siguiente`):
 * si la transacción revierte, el número no se pierde.
 */
@Entity('correlativo')
@Index('uq_correlativo_tipo', ['idNegocio', 'tipoDocumento'], { unique: true })
@Check(
  'ck_correlativo_tipo',
  `"tipo_documento" IN ('COMPRA', 'VENTA', 'GASTO', 'AJUSTE_INVENTARIO', 'ASIENTO')`,
)
@Check('ck_correlativo_no_negativo', `"ultimo_numero" >= 0`)
export class Correlativo extends BaseNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_correlativo',
    primaryKeyConstraintName: 'pk_correlativo',
  })
  idCorrelativo!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_correlativo_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'tipo_documento', type: 'varchar', length: 30 })
  tipoDocumento!: TipoCorrelativo;

  @Column({ name: 'ultimo_numero', type: 'integer', default: 0 })
  ultimoNumero!: number;
}

import { Check, Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { Decimal } from 'decimal.js';
import { BaseEntity } from '@common/entities';
import { decimalTransformer } from '@common/utils/decimal.transformer';
import type { CodigoRegimen } from '../constants/plataforma.constants';

/**
 * Catálogo **global** de regímenes (spec §5.1): sin `id_negocio`. Las filas
 * llegan por migración; las tasas son parámetros del sistema, no constantes
 * del código.
 */
@Entity('regimen_tributario')
@Index('uq_regimen_tributario_codigo', ['codigo'], { unique: true })
@Check(
  'ck_regimen_tributario_tasas',
  `"tasa_iva" >= 0 AND "tasa_iva" < 1 AND "tasa_it" >= 0 AND "tasa_it" < 1`,
)
@Check(
  'ck_regimen_tributario_sin_factura',
  `"factura" OR ("tasa_iva" = 0 AND "tasa_it" = 0)`,
)
export class RegimenTributario extends BaseEntity {
  @PrimaryGeneratedColumn({
    name: 'id_regimen',
    primaryKeyConstraintName: 'pk_regimen_tributario',
  })
  idRegimen!: number;

  @Column({ type: 'varchar', length: 20 })
  codigo!: CodigoRegimen;

  @Column({ type: 'varchar', length: 100 })
  nombre!: string;

  /** El régimen General factura todas sus ventas; el Simplificado no. */
  @Column({ type: 'boolean' })
  factura!: boolean;

  @Column({
    name: 'tasa_iva',
    type: 'numeric',
    precision: 5,
    scale: 4,
    transformer: decimalTransformer,
  })
  tasaIva!: Decimal;

  @Column({
    name: 'tasa_it',
    type: 'numeric',
    precision: 5,
    scale: 4,
    transformer: decimalTransformer,
  })
  tasaIt!: Decimal;
}

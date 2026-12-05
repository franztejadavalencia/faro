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

/**
 * Porcentaje de los gastos indirectos que se asigna a una línea con el criterio `MANUAL_LINEA`
 * (spec §5.4, decisiones 143 y 175). Es la configuración **vigente**: el `PUT` reemplaza el juego
 * completo (desactiva las filas anteriores) y rige en el próximo cierre.
 */
@Entity('prorrateo_linea')
@Index('uq_prorrateo_linea_negocio', ['idProrrateoLinea', 'idNegocio'], {
  unique: true,
})
@Index('uq_prorrateo_linea', ['idNegocio', 'idLinea'], {
  unique: true,
  where: 'id_estado = 1',
})
@Check(
  'ck_prorrateo_linea_porcentaje',
  `"porcentaje" > 0 AND "porcentaje" <= 100`,
)
export class ProrrateoLinea extends BaseNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_prorrateo_linea',
    primaryKeyConstraintName: 'pk_prorrateo_linea',
  })
  idProrrateoLinea!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_prorrateo_linea_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_linea', type: 'integer' })
  idLinea!: number;

  @ManyToOne(() => Linea)
  @JoinColumn([
    {
      name: 'id_linea',
      referencedColumnName: 'idLinea',
      foreignKeyConstraintName: 'fk_prorrateo_linea_linea',
    },
    {
      name: 'id_negocio',
      referencedColumnName: 'idNegocio',
      foreignKeyConstraintName: 'fk_prorrateo_linea_linea',
    },
  ])
  linea?: Linea;

  @Column({
    type: 'numeric',
    precision: 5,
    scale: 2,
    transformer: decimalTransformer,
  })
  porcentaje!: Decimal;
}

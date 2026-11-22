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
import { Negocio } from './negocio.entity';
import { RegimenTributario } from './regimen-tributario.entity';

/**
 * Historial de régimen (decisión 15): el régimen de una fecha es la fila con
 * la mayor `fecha_desde <= fecha`. `fecha_desde` es siempre el día 1 de un mes
 * abierto (lo de «abierto» lo valida el servicio de cambio, D2).
 */
@Entity('negocio_regimen')
@Index('uq_negocio_regimen_fecha', ['idNegocio', 'fechaDesde'], {
  unique: true,
})
@Check('ck_negocio_regimen_dia_1', `EXTRACT(day FROM "fecha_desde") = 1`)
export class NegocioRegimen extends BaseNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_negocio_regimen',
    primaryKeyConstraintName: 'pk_negocio_regimen',
  })
  idNegocioRegimen!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_negocio_regimen_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_regimen', type: 'integer' })
  idRegimen!: number;

  @ManyToOne(() => RegimenTributario)
  @JoinColumn({
    name: 'id_regimen',
    foreignKeyConstraintName: 'fk_negocio_regimen_regimen',
  })
  regimen?: RegimenTributario;

  @Column({ name: 'fecha_desde', type: 'date' })
  fechaDesde!: string;
}

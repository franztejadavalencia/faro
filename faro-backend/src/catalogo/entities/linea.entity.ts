import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { BaseNegocioEntity } from '@common/entities';
import { Negocio } from '@plataforma/entities/negocio.entity';

/**
 * Línea de productos (spec §4.4). `uq_linea_nombre` es un índice de expresión
 * (`lower(nombre)`, solo activas): vive en la migración. `uq_linea_negocio` es el destino de las
 * FK compuestas de `producto` y `prorrateo_linea` (decisión 169).
 */
@Entity('linea')
@Index('uq_linea_negocio', ['idLinea', 'idNegocio'], { unique: true })
@Index('uq_linea_nombre', { synchronize: false })
export class Linea extends BaseNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_linea',
    primaryKeyConstraintName: 'pk_linea',
  })
  idLinea!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_linea_negocio',
  })
  negocio?: Negocio;

  @Column({ type: 'varchar', length: 100 })
  nombre!: string;
}

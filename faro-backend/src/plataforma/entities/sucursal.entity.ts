import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { BaseNegocioEntity } from '@common/entities';
import { Negocio } from './negocio.entity';

/**
 * Punto físico del negocio. Cada negocio tiene una principal activa (la crea el
 * registro, D2); la UI de sucursales es P+. `uq_sucursal_nombre` es un índice
 * de expresión (`lower(nombre)`): vive en la migración y aquí va con
 * `synchronize: false`.
 */
@Entity('sucursal')
/** Destino de las FK compuestas del núcleo (decisión 169, D5). */
@Index('uq_sucursal_negocio', ['idSucursal', 'idNegocio'], { unique: true })
@Index('uq_sucursal_principal', ['idNegocio'], {
  unique: true,
  where: 'es_principal AND id_estado = 1',
})
@Index('uq_sucursal_nombre', { synchronize: false })
export class Sucursal extends BaseNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_sucursal',
    primaryKeyConstraintName: 'pk_sucursal',
  })
  idSucursal!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_sucursal_negocio',
  })
  negocio?: Negocio;

  @Column({ type: 'varchar', length: 100 })
  nombre!: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  direccion!: string | null;

  @Column({ name: 'es_principal', type: 'boolean', default: false })
  esPrincipal!: boolean;
}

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
import { Persona } from '@seguridad/entities/persona.entity';

/**
 * Proveedor (decisión 43): solo los datos comerciales; nombre, documento y contacto viven en
 * `persona`. Una persona es proveedor activo una sola vez.
 */
@Entity('proveedor')
@Index('uq_proveedor_negocio', ['idProveedor', 'idNegocio'], { unique: true })
@Index('uq_proveedor_persona', ['idNegocio', 'idPersona'], {
  unique: true,
  where: 'id_estado = 1',
})
export class Proveedor extends BaseNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_proveedor',
    primaryKeyConstraintName: 'pk_proveedor',
  })
  idProveedor!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_proveedor_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_persona', type: 'integer' })
  idPersona!: number;

  @ManyToOne(() => Persona)
  @JoinColumn([
    {
      name: 'id_persona',
      referencedColumnName: 'idPersona',
      foreignKeyConstraintName: 'fk_proveedor_persona',
    },
    {
      name: 'id_negocio',
      referencedColumnName: 'idNegocio',
      foreignKeyConstraintName: 'fk_proveedor_persona',
    },
  ])
  persona?: Persona;

  @Column({ type: 'varchar', length: 500, nullable: true })
  notas!: string | null;
}

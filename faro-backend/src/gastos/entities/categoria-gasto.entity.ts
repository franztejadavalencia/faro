import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { BaseNegocioEntity } from '@common/entities';
import { Cuenta } from '@contabilidad/entities/cuenta.entity';
import { Negocio } from '@plataforma/entities/negocio.entity';

/**
 * Categoría de gasto indirecto (spec §4.3, decisión 40): cada una cuelga de su subcuenta
 * `5.2.1.NN`, que nace con ella. Desactivarla (`id_estado = 0`) no toca la cuenta: sus asientos
 * siguen apuntando a ella. `uq_categoria_gasto_nombre` es un índice de expresión
 * (`lower(nombre)`): vive en la migración y aquí va con `synchronize: false`.
 */
@Entity('categoria_gasto')
/** Destino de las FK compuestas del núcleo (decisión 169, D5). */
@Index('uq_categoria_gasto_negocio', ['idCategoriaGasto', 'idNegocio'], {
  unique: true,
})
@Index('uq_categoria_gasto_nombre', { synchronize: false })
@Index('uq_categoria_gasto_cuenta', ['idCuenta'], { unique: true })
export class CategoriaGasto extends BaseNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_categoria_gasto',
    primaryKeyConstraintName: 'pk_categoria_gasto',
  })
  idCategoriaGasto!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_categoria_gasto_negocio',
  })
  negocio?: Negocio;

  @Column({ type: 'varchar', length: 100 })
  nombre!: string;

  @Column({ name: 'id_cuenta', type: 'integer' })
  idCuenta!: number;

  @ManyToOne(() => Cuenta)
  @JoinColumn({
    name: 'id_cuenta',
    foreignKeyConstraintName: 'fk_categoria_gasto_cuenta',
  })
  cuenta?: Cuenta;
}

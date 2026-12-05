import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { BaseAnulableEntity } from '@common/entities';
import { JoinColumnCompuesta, listaSql } from '@common/utils/columnas';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { Sucursal } from '@plataforma/entities/sucursal.entity';
import { TIPOS_AJUSTE, TipoAjuste } from '../constants/inventario.constants';

/**
 * Ajuste de inventario (§7 Documentos); el inventario inicial es un ajuste `INICIAL`. Sin
 * `id_regimen` ni totales: no tiene impuestos (decisión 180). Solo se anula, nunca se edita
 * (trigger `fn_documento_solo_anulacion`, decisión 174).
 */
@Entity('ajuste_inventario')
@Index('uq_ajuste_inventario_numero', ['idNegocio', 'numero'], { unique: true })
@Index('uq_ajuste_inventario_negocio', ['idAjusteInventario', 'idNegocio'], {
  unique: true,
})
@Index('ix_ajuste_inventario_fecha', ['idNegocio', 'fecha'])
@Check('ck_ajuste_inventario_tipo', `"tipo" IN (${listaSql(TIPOS_AJUSTE)})`)
export class AjusteInventario extends BaseAnulableEntity {
  @PrimaryGeneratedColumn({
    name: 'id_ajuste_inventario',
    primaryKeyConstraintName: 'pk_ajuste_inventario',
  })
  idAjusteInventario!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_ajuste_inventario_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_sucursal', type: 'integer' })
  idSucursal!: number;

  @ManyToOne(() => Sucursal)
  @JoinColumnCompuesta('fk_ajuste_inventario_sucursal', {
    id_sucursal: 'idSucursal',
    id_negocio: 'idNegocio',
  })
  sucursal?: Sucursal;

  @Column({ type: 'integer' })
  numero!: number;

  @Column({ type: 'date' })
  fecha!: string;

  @Column({ type: 'varchar', length: 15 })
  tipo!: TipoAjuste;

  @Column({ type: 'varchar', length: 500 })
  motivo!: string;
}

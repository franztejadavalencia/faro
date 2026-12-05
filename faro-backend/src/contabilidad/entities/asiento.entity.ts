import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { BaseInmutableNegocioEntity } from '@common/entities';
import { JoinColumnCompuesta, listaSql } from '@common/utils/columnas';
import { Compra } from '@compras/entities/compra.entity';
import { Gasto } from '@gastos/entities/gasto.entity';
import { AjusteInventario } from '@inventario/entities/ajuste-inventario.entity';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { Venta } from '@ventas/entities/venta.entity';
import { TIPOS_ASIENTO, TipoAsiento } from '../constants/asiento.constants';

/**
 * Asiento (§7 Contabilidad), de solo inserción. Una FK compuesta por tipo de documento (decisión
 * 35) y **un asiento automático por documento** (decisión 170); la reversión apunta al mismo
 * documento y al asiento revertido, una sola vez. El cuadre lo exige además la base al `COMMIT`
 * (`fn_asiento_cuadrado`, decisión 171).
 */
@Entity('asiento')
@Index('uq_asiento_numero', ['idNegocio', 'numero'], { unique: true })
@Index('uq_asiento_negocio', ['idAsiento', 'idNegocio'], { unique: true })
@Index('uq_asiento_revertido', ['idAsientoRevertido'], {
  unique: true,
  where: '"id_asiento_revertido" IS NOT NULL',
})
@Index('uq_asiento_compra_automatico', ['idCompra'], {
  unique: true,
  where: `"tipo" = 'AUTOMATICO'`,
})
@Index('uq_asiento_venta_automatico', ['idVenta'], {
  unique: true,
  where: `"tipo" = 'AUTOMATICO'`,
})
@Index('uq_asiento_gasto_automatico', ['idGasto'], {
  unique: true,
  where: `"tipo" = 'AUTOMATICO'`,
})
@Index('uq_asiento_ajuste_inventario_automatico', ['idAjusteInventario'], {
  unique: true,
  where: `"tipo" = 'AUTOMATICO'`,
})
@Index('ix_asiento_fecha', ['idNegocio', 'fecha', 'numero'])
@Check('ck_asiento_numero', `"numero" > 0`)
@Check('ck_asiento_tipo', `"tipo" IN (${listaSql(TIPOS_ASIENTO)})`)
@Check(
  'ck_asiento_documento',
  `("tipo" = 'MANUAL' AND num_nonnulls("id_compra", "id_venta", "id_gasto", "id_ajuste_inventario") = 0) OR ("tipo" <> 'MANUAL' AND num_nonnulls("id_compra", "id_venta", "id_gasto", "id_ajuste_inventario") = 1)`,
)
@Check(
  'ck_asiento_reversion',
  `("tipo" = 'REVERSION') = ("id_asiento_revertido" IS NOT NULL)`,
)
export class Asiento extends BaseInmutableNegocioEntity {
  @PrimaryGeneratedColumn({
    name: 'id_asiento',
    primaryKeyConstraintName: 'pk_asiento',
  })
  idAsiento!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_asiento_negocio',
  })
  negocio?: Negocio;

  /** Correlativo `ASIENTO`, continuo por negocio (decisión 142). */
  @Column({ type: 'integer' })
  numero!: number;

  @Column({ type: 'date' })
  fecha!: string;

  @Column({ type: 'varchar', length: 300 })
  glosa!: string;

  @Column({ type: 'varchar', length: 12 })
  tipo!: TipoAsiento;

  @Column({ name: 'id_compra', type: 'integer', nullable: true })
  idCompra!: number | null;

  @ManyToOne(() => Compra, { nullable: true })
  @JoinColumnCompuesta('fk_asiento_compra', {
    id_compra: 'idCompra',
    id_negocio: 'idNegocio',
  })
  compra?: Compra | null;

  @Column({ name: 'id_venta', type: 'integer', nullable: true })
  idVenta!: number | null;

  @ManyToOne(() => Venta, { nullable: true })
  @JoinColumnCompuesta('fk_asiento_venta', {
    id_venta: 'idVenta',
    id_negocio: 'idNegocio',
  })
  venta?: Venta | null;

  @Column({ name: 'id_gasto', type: 'integer', nullable: true })
  idGasto!: number | null;

  @ManyToOne(() => Gasto, { nullable: true })
  @JoinColumnCompuesta('fk_asiento_gasto', {
    id_gasto: 'idGasto',
    id_negocio: 'idNegocio',
  })
  gasto?: Gasto | null;

  @Column({ name: 'id_ajuste_inventario', type: 'integer', nullable: true })
  idAjusteInventario!: number | null;

  @ManyToOne(() => AjusteInventario, { nullable: true })
  @JoinColumnCompuesta('fk_asiento_ajuste_inventario', {
    id_ajuste_inventario: 'idAjusteInventario',
    id_negocio: 'idNegocio',
  })
  ajusteInventario?: AjusteInventario | null;

  @Column({ name: 'id_asiento_revertido', type: 'integer', nullable: true })
  idAsientoRevertido!: number | null;

  @ManyToOne(() => Asiento, { nullable: true })
  @JoinColumnCompuesta('fk_asiento_revertido', {
    id_asiento_revertido: 'idAsiento',
    id_negocio: 'idNegocio',
  })
  asientoRevertido?: Asiento | null;
}

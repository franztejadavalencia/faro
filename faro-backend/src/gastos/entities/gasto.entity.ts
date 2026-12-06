import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Decimal } from 'decimal.js';
import { BaseAnulableEntity } from '@common/entities';
import { MEDIOS_PAGO, MedioPago } from '@common/constants/documentos.constants';
import {
  ColumnaMonto,
  JoinColumnCompuesta,
  listaSql,
} from '@common/utils/columnas';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { RegimenTributario } from '@plataforma/entities/regimen-tributario.entity';
import { Sucursal } from '@plataforma/entities/sucursal.entity';
import { CategoriaGasto } from './categoria-gasto.entity';

/**
 * Gasto indirecto (§7 Documentos), sin detalle: una categoría por gasto. `id_gasto_origen` es el
 * gasto del que se copió (recurrentes); `uq_gasto_origen` evita copiar dos veces. Solo se anula,
 * nunca se edita (decisión 174).
 */
@Entity('gasto')
@Index('uq_gasto_numero', ['idNegocio', 'numero'], { unique: true })
@Index('uq_gasto_negocio', ['idGasto', 'idNegocio'], { unique: true })
@Index('ix_gasto_fecha', ['idNegocio', 'fecha'])
@Index('uq_gasto_clave_envio', ['idNegocio', 'claveEnvio'], {
  unique: true,
  where: '"clave_envio" IS NOT NULL',
})
@Index('uq_gasto_origen', ['idGastoOrigen'], {
  unique: true,
  where: '"id_gasto_origen" IS NOT NULL AND NOT "anulado"',
})
@Check('ck_gasto_factura', `"con_factura" OR "numero_factura" IS NULL`)
@Check('ck_gasto_medio_pago', `"medio_pago" IN (${listaSql(MEDIOS_PAGO)})`)
@Check('ck_gasto_montos', `"bruto" > 0 AND "iva" >= 0 AND "neto" >= 0`)
@Check('ck_gasto_neto', `"neto" = "bruto" - "iva"`)
export class Gasto extends BaseAnulableEntity {
  @PrimaryGeneratedColumn({
    name: 'id_gasto',
    primaryKeyConstraintName: 'pk_gasto',
  })
  idGasto!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_gasto_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_sucursal', type: 'integer' })
  idSucursal!: number;

  @ManyToOne(() => Sucursal)
  @JoinColumnCompuesta('fk_gasto_sucursal', {
    id_sucursal: 'idSucursal',
    id_negocio: 'idNegocio',
  })
  sucursal?: Sucursal;

  @Column({ type: 'integer' })
  numero!: number;

  @Column({ type: 'date' })
  fecha!: string;

  @Column({ name: 'id_categoria_gasto', type: 'integer' })
  idCategoriaGasto!: number;

  @ManyToOne(() => CategoriaGasto)
  @JoinColumnCompuesta('fk_gasto_categoria_gasto', {
    id_categoria_gasto: 'idCategoriaGasto',
    id_negocio: 'idNegocio',
  })
  categoriaGasto?: CategoriaGasto;

  @Column({ type: 'varchar', length: 300 })
  descripcion!: string;

  @Column({ name: 'id_regimen', type: 'integer' })
  idRegimen!: number;

  @ManyToOne(() => RegimenTributario)
  @JoinColumn({
    name: 'id_regimen',
    foreignKeyConstraintName: 'fk_gasto_regimen',
  })
  regimen?: RegimenTributario;

  @Column({ name: 'con_factura', type: 'boolean' })
  conFactura!: boolean;

  @Column({
    name: 'numero_factura',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  numeroFactura!: string | null;

  @Column({ name: 'medio_pago', type: 'varchar', length: 10 })
  medioPago!: MedioPago;

  /** Un reenvío con la misma clave devuelve el gasto guardado (decisiones 119 y 212). */
  @Column({ name: 'clave_envio', type: 'uuid', nullable: true })
  claveEnvio!: string | null;

  @ColumnaMonto('bruto')
  bruto!: Decimal;

  @ColumnaMonto('iva')
  iva!: Decimal;

  @ColumnaMonto('neto')
  neto!: Decimal;

  @Column({ name: 'es_recurrente', type: 'boolean', default: false })
  esRecurrente!: boolean;

  @Column({ name: 'id_gasto_origen', type: 'integer', nullable: true })
  idGastoOrigen!: number | null;

  @ManyToOne(() => Gasto, { nullable: true })
  @JoinColumnCompuesta('fk_gasto_origen', {
    id_gasto_origen: 'idGasto',
    id_negocio: 'idNegocio',
  })
  gastoOrigen?: Gasto | null;
}

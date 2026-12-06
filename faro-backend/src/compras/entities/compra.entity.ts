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
import { Proveedor } from '@catalogo/entities/proveedor.entity';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { RegimenTributario } from '@plataforma/entities/regimen-tributario.entity';
import { Sucursal } from '@plataforma/entities/sucursal.entity';

/**
 * Compra (§7 Documentos, decisión 14): neto = costo, sin IT (decisión 180). El proveedor es
 * opcional (decisión 177). Solo se anula, nunca se edita (decisión 174).
 */
@Entity('compra')
@Index('uq_compra_numero', ['idNegocio', 'numero'], { unique: true })
@Index('uq_compra_negocio', ['idCompra', 'idNegocio'], { unique: true })
@Index('ix_compra_fecha', ['idNegocio', 'fecha'])
@Index('uq_compra_clave_envio', ['idNegocio', 'claveEnvio'], {
  unique: true,
  where: '"clave_envio" IS NOT NULL',
})
@Check('ck_compra_factura', `"con_factura" OR "numero_factura" IS NULL`)
@Check('ck_compra_medio_pago', `"medio_pago" IN (${listaSql(MEDIOS_PAGO)})`)
@Check(
  'ck_compra_totales',
  `"total_bruto" >= 0 AND "total_iva" >= 0 AND "total_neto" >= 0`,
)
@Check('ck_compra_descuento', `"total_descuento" = 0`)
@Check(
  'ck_compra_neto',
  `"total_neto" = "total_bruto" - "total_descuento" - "total_iva"`,
)
export class Compra extends BaseAnulableEntity {
  @PrimaryGeneratedColumn({
    name: 'id_compra',
    primaryKeyConstraintName: 'pk_compra',
  })
  idCompra!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_compra_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_sucursal', type: 'integer' })
  idSucursal!: number;

  @ManyToOne(() => Sucursal)
  @JoinColumnCompuesta('fk_compra_sucursal', {
    id_sucursal: 'idSucursal',
    id_negocio: 'idNegocio',
  })
  sucursal?: Sucursal;

  @Column({ type: 'integer' })
  numero!: number;

  @Column({ type: 'date' })
  fecha!: string;

  /** `null` = «sin proveedor» (decisión 177). */
  @Column({ name: 'id_proveedor', type: 'integer', nullable: true })
  idProveedor!: number | null;

  @ManyToOne(() => Proveedor, { nullable: true })
  @JoinColumnCompuesta('fk_compra_proveedor', {
    id_proveedor: 'idProveedor',
    id_negocio: 'idNegocio',
  })
  proveedor?: Proveedor | null;

  /** El régimen vigente en su fecha (decisión 15); no se recalcula. */
  @Column({ name: 'id_regimen', type: 'integer' })
  idRegimen!: number;

  @ManyToOne(() => RegimenTributario)
  @JoinColumn({
    name: 'id_regimen',
    foreignKeyConstraintName: 'fk_compra_regimen',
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

  /** Un reenvío con la misma clave devuelve la compra guardada (decisiones 119 y 212). */
  @Column({ name: 'clave_envio', type: 'uuid', nullable: true })
  claveEnvio!: string | null;

  @ColumnaMonto('total_bruto')
  totalBruto!: Decimal;

  @ColumnaMonto('total_descuento')
  totalDescuento!: Decimal;

  @ColumnaMonto('total_iva')
  totalIva!: Decimal;

  @ColumnaMonto('total_neto')
  totalNeto!: Decimal;

  @Column({ type: 'varchar', length: 500, nullable: true })
  observacion!: string | null;
}

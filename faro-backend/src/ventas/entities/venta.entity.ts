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
import { Usuario } from '@seguridad/entities/usuario.entity';
import { TIPOS_VENTA, TipoVenta } from '../constants/ventas.constants';

/**
 * Venta del POS o resumida (§7 Documentos). `total_neto` es la venta neta (VN). `id_usuario` es
 * quien vende (decisión 180) y `clave_envio` evita duplicar un reenvío (decisión 119). Solo se
 * anula, nunca se edita (decisión 174).
 */
@Entity('venta')
@Index('uq_venta_numero', ['idNegocio', 'numero'], { unique: true })
@Index('uq_venta_negocio', ['idVenta', 'idNegocio'], { unique: true })
@Index('ix_venta_fecha', ['idNegocio', 'fecha'])
@Index('ix_venta_usuario', ['idNegocio', 'idUsuario', 'fecha'])
@Index('uq_venta_clave_envio', ['idNegocio', 'claveEnvio'], {
  unique: true,
  where: '"clave_envio" IS NOT NULL',
})
@Check('ck_venta_tipo', `"tipo" IN (${listaSql(TIPOS_VENTA)})`)
@Check('ck_venta_medio_pago', `"medio_pago" IN (${listaSql(MEDIOS_PAGO)})`)
@Check(
  'ck_venta_totales',
  `"total_bruto" >= 0 AND "total_iva" >= 0 AND "total_it" >= 0 AND "total_neto" >= 0 AND "total_costo" >= 0`,
)
@Check('ck_venta_descuento', `"total_descuento" = 0`)
@Check(
  'ck_venta_neto',
  `"total_neto" = "total_bruto" - "total_descuento" - "total_iva" - "total_it"`,
)
export class Venta extends BaseAnulableEntity {
  @PrimaryGeneratedColumn({
    name: 'id_venta',
    primaryKeyConstraintName: 'pk_venta',
  })
  idVenta!: number;

  @ManyToOne(() => Negocio)
  @JoinColumn({
    name: 'id_negocio',
    foreignKeyConstraintName: 'fk_venta_negocio',
  })
  negocio?: Negocio;

  @Column({ name: 'id_sucursal', type: 'integer' })
  idSucursal!: number;

  @ManyToOne(() => Sucursal)
  @JoinColumnCompuesta('fk_venta_sucursal', {
    id_sucursal: 'idSucursal',
    id_negocio: 'idNegocio',
  })
  sucursal?: Sucursal;

  /** Número del comprobante interno. */
  @Column({ type: 'integer' })
  numero!: number;

  @Column({ type: 'date' })
  fecha!: string;

  @Column({ type: 'varchar', length: 10 })
  tipo!: TipoVenta;

  @Column({ name: 'id_usuario', type: 'integer' })
  idUsuario!: number;

  @ManyToOne(() => Usuario)
  @JoinColumnCompuesta('fk_venta_usuario', {
    id_usuario: 'idUsuario',
    id_negocio: 'idNegocio',
  })
  usuario?: Usuario;

  @Column({ name: 'id_regimen', type: 'integer' })
  idRegimen!: number;

  @ManyToOne(() => RegimenTributario)
  @JoinColumn({
    name: 'id_regimen',
    foreignKeyConstraintName: 'fk_venta_regimen',
  })
  regimen?: RegimenTributario;

  @Column({ name: 'medio_pago', type: 'varchar', length: 10 })
  medioPago!: MedioPago;

  @Column({ name: 'clave_envio', type: 'uuid', nullable: true })
  claveEnvio!: string | null;

  @ColumnaMonto('total_bruto')
  totalBruto!: Decimal;

  @ColumnaMonto('total_descuento')
  totalDescuento!: Decimal;

  @ColumnaMonto('total_iva')
  totalIva!: Decimal;

  @ColumnaMonto('total_it')
  totalIt!: Decimal;

  @ColumnaMonto('total_neto')
  totalNeto!: Decimal;

  @ColumnaMonto('total_costo')
  totalCosto!: Decimal;
}

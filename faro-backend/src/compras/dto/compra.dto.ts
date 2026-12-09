import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MEDIOS_PAGO, MedioPago } from '@common/constants/documentos.constants';
import { PaginacionDto } from '@common/dto/paginacion.dto';
import { aBooleano, MensajeNumero, recortar } from '@catalogo/dto/comunes.dto';
import { FORMATO_CANTIDAD, FORMATO_MONTO } from '@catalogo/utils/numeros';
import type { UnidadProducto } from '@catalogo/entities/producto.entity';
import type { CodigoRegimen } from '@plataforma/constants/plataforma.constants';
import type { UsuarioAnulacion } from '@seguridad/utils/usuario-anulacion';

export const MAX_LINEAS_COMPRA = 200;

export class LineaCompraNuevaDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idProducto!: number;

  @IsString()
  @Matches(FORMATO_CANTIDAD, { message: MensajeNumero.cantidad })
  cantidad!: string;

  /** Lo pagado por la línea, con impuestos (decisión 204). */
  @IsString()
  @Matches(FORMATO_MONTO, { message: MensajeNumero.monto })
  importe!: string;
}

export class CrearCompraDto {
  @IsDateString({ strict: true }, { message: 'La fecha debe ser AAAA-MM-DD.' })
  fecha!: string;

  /** Sin proveedor: se omite (decisión 177). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idProveedor?: number;

  @IsBoolean()
  conFactura!: boolean;

  @IsOptional()
  @Transform(recortar)
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  numeroFactura?: string;

  @IsIn(MEDIOS_PAGO)
  medioPago!: MedioPago;

  /** Opcional (decisión 212): un reenvío con la misma clave devuelve la compra guardada. */
  @ApiProperty({ format: 'uuid', required: false })
  @IsOptional()
  @IsUUID('all', { message: 'La clave de envío debe ser un UUID.' })
  claveEnvio?: string;

  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(500)
  observacion?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'La compra necesita al menos una línea.' })
  @ArrayMaxSize(MAX_LINEAS_COMPRA)
  @ValidateNested({ each: true })
  @Type(() => LineaCompraNuevaDto)
  lineas!: LineaCompraNuevaDto[];
}

export class FiltroComprasDto extends PaginacionDto {
  /** Por defecto, el primer día del mes en curso. */
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'desde debe ser AAAA-MM-DD.' })
  desde?: string;

  /** Por defecto, hoy. */
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'hasta debe ser AAAA-MM-DD.' })
  hasta?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idProveedor?: number;

  /** Por defecto solo las no anuladas. */
  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  incluirAnulados?: boolean;
}

/** Los montos se omiten sin `compras.ver_costos` (decisión 205). */
export class LineaCompraDto {
  idCompraDetalle!: number;
  idProducto!: number;
  codigo!: string;
  nombre!: string;
  /** Para mostrar la cantidad por su unidad: entera en `UNIDAD`, 3 decimales en el resto. */
  unidad!: UnidadProducto;
  cantidad!: string;
  precioUnitario?: string;
  bruto?: string;
  descuento?: string;
  iva?: string;
  neto?: string;
  costoUnitario?: string;
}

export class CompraResumenDto {
  idCompra!: number;
  numero!: number;
  fecha!: string;
  proveedor!: { idProveedor: number; nombre: string } | null;
  regimen!: { idRegimen: number; codigo: CodigoRegimen; nombre: string };
  conFactura!: boolean;
  numeroFactura!: string | null;
  medioPago!: MedioPago;
  cantidadLineas!: number;
  totalBruto?: string;
  totalDescuento?: string;
  totalIva?: string;
  totalNeto?: string;
  anulado!: boolean;
  motivoAnulacion!: string | null;
  usuarioAnulacion!: UsuarioAnulacion | null;
}

export class CompraDto extends CompraResumenDto {
  observacion!: string | null;
  lineas!: LineaCompraDto[];
}

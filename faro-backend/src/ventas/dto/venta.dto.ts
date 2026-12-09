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
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';
import { MEDIOS_PAGO, MedioPago } from '@common/constants/documentos.constants';
import { PaginaDe, PaginacionDto } from '@common/dto/paginacion.dto';
import { aBooleano, MensajeNumero } from '@catalogo/dto/comunes.dto';
import { FORMATO_CANTIDAD, FORMATO_MONTO } from '@catalogo/utils/numeros';
import type { UnidadProducto } from '@catalogo/entities/producto.entity';
import type { CodigoRegimen } from '@plataforma/constants/plataforma.constants';
import type { UsuarioAnulacion } from '@seguridad/utils/usuario-anulacion';
import { TIPOS_VENTA, TipoVenta } from '../constants/ventas.constants';

export const MAX_LINEAS_VENTA = 200;

const MENSAJE_CLAVE = 'La clave de envío debe ser un UUID.';

/** Una línea del POS: el precio sale del catálogo, no del cliente (decisión 206). */
export class LineaPosDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idProducto!: number;

  @IsString()
  @Matches(FORMATO_CANTIDAD, { message: MensajeNumero.cantidad })
  cantidad!: string;
}

/** Venta del POS: con la fecha de hoy y el vendedor de la sesión. */
export class CrearVentaPosDto {
  /** La genera el POS por venta; un reenvío con la misma devuelve la guardada (decisión 119). */
  @ApiProperty({
    format: 'uuid',
    example: '5f0e8a3c-3b0e-4c1e-9a55-7d2f1c0b6e41',
  })
  @IsUUID('all', { message: MENSAJE_CLAVE })
  claveEnvio!: string;

  @IsIn(MEDIOS_PAGO)
  medioPago!: MedioPago;

  @IsArray()
  @ArrayMinSize(1, { message: 'La venta necesita al menos una línea.' })
  @ArrayMaxSize(MAX_LINEAS_VENTA)
  @ValidateNested({ each: true })
  @Type(() => LineaPosDto)
  lineas!: LineaPosDto[];
}

/** Una línea de la venta resumida: cantidad e importe cobrado (decisión 207). */
export class LineaResumidaDto extends LineaPosDto {
  @IsString()
  @Matches(FORMATO_MONTO, { message: MensajeNumero.monto })
  importe!: string;
}

/** Venta manual resumida: fecha y vendedor elegidos. */
export class CrearVentaResumidaDto {
  @IsDateString({ strict: true }, { message: 'La fecha debe ser AAAA-MM-DD.' })
  fecha!: string;

  /** El vendedor; por defecto, el usuario de la sesión. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idUsuario?: number;

  @IsIn(MEDIOS_PAGO)
  medioPago!: MedioPago;

  /** Opcional (decisión 208): con ella, un doble envío del formulario no crea dos ventas. */
  @ApiProperty({ format: 'uuid', required: false })
  @IsOptional()
  @IsUUID('all', { message: MENSAJE_CLAVE })
  claveEnvio?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'La venta necesita al menos una línea.' })
  @ArrayMaxSize(MAX_LINEAS_VENTA)
  @ValidateNested({ each: true })
  @Type(() => LineaResumidaDto)
  lineas!: LineaResumidaDto[];
}

export class FiltroVentasDto extends PaginacionDto {
  /** Por defecto, hoy. */
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'desde debe ser AAAA-MM-DD.' })
  desde?: string;

  /** Por defecto, hoy. */
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'hasta debe ser AAAA-MM-DD.' })
  hasta?: string;

  /** El vendedor. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idUsuario?: number;

  @ApiProperty({ enum: TIPOS_VENTA, required: false })
  @IsOptional()
  @IsIn(TIPOS_VENTA)
  tipo?: TipoVenta;

  /** Por defecto solo las no anuladas. */
  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  incluirAnulados?: boolean;
}

/** `costo` se omite sin `ventas.ver_costos` (decisión 49). */
export class LineaVentaDto {
  idVentaDetalle!: number;
  idProducto!: number;
  codigo!: string;
  nombre!: string;
  /** Para mostrar la cantidad por su unidad: entera en `UNIDAD`, 3 decimales en el resto. */
  unidad!: UnidadProducto;
  cantidad!: string;
  precioUnitario!: string;
  bruto!: string;
  descuento!: string;
  iva!: string;
  it!: string;
  /** La venta neta de la línea (VN_i). */
  neto!: string;
  costo?: string;
}

export class VendedorDto {
  idUsuario!: number;
  nombre!: string;
}

export class VentaResumenDto {
  idVenta!: number;
  numero!: number;
  fecha!: string;
  @ApiProperty({ enum: TIPOS_VENTA })
  tipo!: TipoVenta;
  vendedor!: VendedorDto;
  regimen!: { idRegimen: number; codigo: CodigoRegimen; nombre: string };
  medioPago!: MedioPago;
  cantidadLineas!: number;
  totalBruto!: string;
  totalDescuento!: string;
  totalIva!: string;
  totalIt!: string;
  /** La venta neta (VN). */
  totalNeto!: string;
  totalCosto?: string;
  anulado!: boolean;
  motivoAnulacion!: string | null;
  usuarioAnulacion!: UsuarioAnulacion | null;
}

export class VentaDto extends VentaResumenDto {
  /** Hora de registro (ISO 8601). */
  fechaRegistro!: string;
  lineas!: LineaVentaDto[];
}

/** Totales de todo el filtro, sin anuladas. */
export class ResumenVentasDto {
  cantidad!: number;
  /** Lo cobrado. */
  totalBruto!: string;
  totalNeto!: string;
}

export class PaginaVentasDto implements PaginaDe<VentaResumenDto> {
  items!: VentaResumenDto[];
  total!: number;
  pagina!: number;
  tamano!: number;
  resumen!: ResumenVentasDto;
}

export class LineaComprobanteDto {
  idProducto!: number;
  codigo!: string;
  nombre!: string;
  /** Para mostrar la cantidad por su unidad: entera en `UNIDAD`, 3 decimales en el resto. */
  unidad!: UnidadProducto;
  cantidad!: string;
  precioUnitario!: string;
  /** Cantidad × precio, redondeado a 2 decimales. */
  importe!: string;
}

/** Comprobante interno del POS (spec §4.6): no es factura y no trae costos. */
export class ComprobanteDto {
  negocio!: { nombre: string; nit: string | null };
  idVenta!: number;
  numero!: number;
  fecha!: string;
  /** Hora de registro (ISO 8601). */
  horaRegistro!: string;
  cajero!: VendedorDto;
  medioPago!: MedioPago;
  lineas!: LineaComprobanteDto[];
  total!: string;
  anulado!: boolean;
}

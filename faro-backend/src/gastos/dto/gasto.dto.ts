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
import { PaginaDe, PaginacionDto } from '@common/dto/paginacion.dto';
import { aBooleano, MensajeNumero, recortar } from '@catalogo/dto/comunes.dto';
import { FORMATO_MONTO } from '@catalogo/utils/numeros';
import type { CodigoRegimen } from '@plataforma/constants/plataforma.constants';
import type { UsuarioAnulacion } from '@seguridad/utils/usuario-anulacion';

export const MAX_GASTOS_POR_COPIA = 100;

const MENSAJE_FECHA = 'La fecha debe ser AAAA-MM-DD.';

/** Un gasto indirecto (spec §4.7): el monto es lo pagado, con impuestos. */
export class CrearGastoDto {
  @IsDateString({ strict: true }, { message: MENSAJE_FECHA })
  fecha!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  idCategoriaGasto!: number;

  @Transform(recortar)
  @IsString()
  @IsNotEmpty({ message: 'Indique la descripción del gasto.' })
  @MaxLength(300)
  descripcion!: string;

  /** Lo pagado (bruto), mayor que 0. */
  @IsString()
  @Matches(FORMATO_MONTO, { message: MensajeNumero.monto })
  monto!: string;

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

  /** Se puede copiar al mes siguiente (por defecto, no). */
  @IsOptional()
  @IsBoolean()
  esRecurrente?: boolean;

  /** Opcional (decisión 212): un reenvío con la misma clave devuelve el gasto guardado. */
  @ApiProperty({ format: 'uuid', required: false })
  @IsOptional()
  @IsUUID('all', { message: 'La clave de envío debe ser un UUID.' })
  claveEnvio?: string;
}

export class FiltroGastosDto extends PaginacionDto {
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
  idCategoriaGasto?: number;

  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  conFactura?: boolean;

  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  soloRecurrentes?: boolean;

  /** Por defecto solo los no anulados. */
  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  incluirAnulados?: boolean;
}

export class FiltroRecurrentesDto {
  /** La fecha de la copia; el origen es el mes anterior. Por defecto, hoy. */
  @IsOptional()
  @IsDateString({ strict: true }, { message: MENSAJE_FECHA })
  fecha?: string;
}

/** Un gasto elegido para copiar; sin `monto`, el del origen (decisión 210). */
export class GastoACopiarDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idGastoOrigen!: number;

  @IsOptional()
  @IsString()
  @Matches(FORMATO_MONTO, { message: MensajeNumero.monto })
  monto?: string;

  /** La factura del mes (no se copia la del origen). */
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  numeroFactura?: string;

  /** Por defecto, `true`: la cadena sigue al mes siguiente. */
  @IsOptional()
  @IsBoolean()
  esRecurrente?: boolean;
}

/** Copia de los recurrentes del mes anterior al de `fecha`, con una sola fecha (decisión 211). */
export class CopiarRecurrentesDto {
  @IsDateString({ strict: true }, { message: MENSAJE_FECHA })
  fecha!: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Elija al menos un gasto para copiar.' })
  @ArrayMaxSize(MAX_GASTOS_POR_COPIA)
  @ValidateNested({ each: true })
  @Type(() => GastoACopiarDto)
  gastos!: GastoACopiarDto[];
}

export class GastoDto {
  idGasto!: number;
  numero!: number;
  fecha!: string;
  categoria!: { idCategoriaGasto: number; nombre: string };
  descripcion!: string;
  regimen!: { idRegimen: number; codigo: CodigoRegimen; nombre: string };
  conFactura!: boolean;
  numeroFactura!: string | null;
  @ApiProperty({ enum: MEDIOS_PAGO })
  medioPago!: MedioPago;
  bruto!: string;
  iva!: string;
  /** Lo que va a la cuenta de la categoría. */
  neto!: string;
  esRecurrente!: boolean;
  /** El gasto del que se copió. */
  idGastoOrigen!: number | null;
  anulado!: boolean;
  motivoAnulacion!: string | null;
  usuarioAnulacion!: UsuarioAnulacion | null;
}

/** Totales de todo el filtro, sin anulados. */
export class ResumenGastosDto {
  cantidad!: number;
  totalBruto!: string;
  totalIva!: string;
  totalNeto!: string;
}

export class PaginaGastosDto implements PaginaDe<GastoDto> {
  items!: GastoDto[];
  total!: number;
  pagina!: number;
  tamano!: number;
  resumen!: ResumenGastosDto;
}

/** Un recurrente del mes anterior, con su copia vigente si ya se copió. */
export class GastoRecurrenteDto extends GastoDto {
  yaCopiado!: boolean;
  copia!: {
    idGasto: number;
    numero: number;
    fecha: string;
    bruto: string;
  } | null;
}

export class ResultadoCopiaDto {
  /** Las copias nuevas. */
  copiados!: GastoDto[];
  /** Las copias que ya existían: no se duplicaron. */
  yaCopiados!: GastoDto[];
}

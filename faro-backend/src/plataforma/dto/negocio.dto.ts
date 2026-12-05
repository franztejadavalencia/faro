import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  CODIGOS_REGIMEN,
  CodigoRegimen,
  CRITERIOS_PRORRATEO,
  CriterioProrrateo,
  METODOS_VALUACION,
  MetodoValuacion,
} from '../constants/plataforma.constants';

const recortar = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** Régimen del catálogo; las tasas como string con 4 decimales (decisión 28). */
export class RegimenTributarioDto {
  @ApiProperty({ enum: CODIGOS_REGIMEN })
  codigo!: CodigoRegimen;

  nombre!: string;

  factura!: boolean;

  @ApiProperty({ example: '0.1300' })
  tasaIva!: string;

  @ApiProperty({ example: '0.0300' })
  tasaIt!: string;
}

export class RegimenVigenteDto extends RegimenTributarioDto {
  /** Día 1 del mes desde el que rige (`AAAA-MM-DD`). */
  fechaDesde!: string;
}

/** Datos del negocio de la sesión. */
export class NegocioDto {
  idNegocio!: number;

  nombre!: string;

  nit!: string | null;

  /** Fijo desde el registro (decisión 8). */
  @ApiProperty({ enum: METODOS_VALUACION })
  metodoValuacion!: MetodoValuacion;

  @ApiProperty({ enum: CRITERIOS_PRORRATEO })
  criterioProrrateo!: CriterioProrrateo;

  /** Día 1 del mes en que empezó a usar FARO; fijo (decisión 59). */
  fechaInicio!: string;

  /** Régimen vigente hoy (según el reloj del sistema). */
  regimenVigente!: RegimenVigenteDto;
}

/**
 * Lo que el dueño puede cambiar. **No** lleva `metodoValuacion` ni
 * `fechaInicio`: son fijos, y con `forbidNonWhitelisted` enviarlos da 400.
 * El régimen cambia por su propia ruta (D2).
 */
export class ActualizarNegocioDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @Transform(recortar)
  nombre?: string;

  /** Solo dígitos, de 5 a 20; `null` lo borra. */
  @IsOptional()
  @IsString()
  @Matches(/^\d{5,20}$/, { message: 'El NIT debe tener de 5 a 20 dígitos.' })
  @Transform(recortar)
  nit?: string | null;

  @IsOptional()
  @IsIn(CRITERIOS_PRORRATEO)
  @ApiProperty({ enum: CRITERIOS_PRORRATEO, required: false })
  criterioProrrateo?: CriterioProrrateo;
}

/** `POST /api/negocio/regimen`: el régimen rige desde el día 1 de un mes abierto (decisión 15). */
export class CambiarRegimenDto {
  @ApiProperty({ enum: CODIGOS_REGIMEN })
  @IsIn(CODIGOS_REGIMEN)
  regimen!: CodigoRegimen;

  /** Día 1 de un mes abierto, sin pasar del mes actual (`AAAA-MM-DD`). */
  @ApiProperty({ example: '2026-12-01' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'La fecha debe tener el formato AAAA-MM-DD.',
  })
  fechaDesde!: string;
}

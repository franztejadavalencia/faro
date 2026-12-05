import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDefined,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  CODIGOS_REGIMEN,
  CodigoRegimen,
  METODOS_VALUACION,
  MetodoValuacion,
} from '../constants/plataforma.constants';

const recortar = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** Sin espacios y en minúsculas: el login único (`lower(usuario)`) compara así (D2, B4). */
const normalizarCorreo = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class NegocioRegistroDto {
  @Transform(recortar)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  nombre!: string;

  /** Solo dígitos, de 5 a 20. */
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @Matches(/^\d{5,20}$/, { message: 'El NIT debe tener de 5 a 20 dígitos.' })
  nit?: string;

  /** Fijo desde el registro (decisión 8). */
  @ApiProperty({ enum: METODOS_VALUACION })
  @IsIn(METODOS_VALUACION)
  metodoValuacion!: MetodoValuacion;

  /** Régimen que rige desde `fechaInicio` (decisión 15). */
  @ApiProperty({ enum: CODIGOS_REGIMEN })
  @IsIn(CODIGOS_REGIMEN)
  regimen!: CodigoRegimen;

  /**
   * Día 1 de un mes entre 12 meses atrás y el actual (`AAAA-MM-DD`); fijo (decisión 59). El
   * servicio la valida con `errorDeFechaInicio`.
   */
  @ApiProperty({ example: '2026-11-01' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'La fecha de inicio debe tener el formato AAAA-MM-DD.',
  })
  fechaInicio!: string;
}

export class DuenoRegistroDto {
  @Transform(recortar)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  nombre!: string;

  @IsOptional()
  @Transform(recortar)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  paterno?: string;

  @IsOptional()
  @Transform(recortar)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  materno?: string;

  /** Es también su login (decisión 43): único en la plataforma, sin distinguir mayúsculas. */
  @Transform(normalizarCorreo)
  @IsEmail({}, { message: 'El correo no es válido.' })
  @MaxLength(100)
  correo!: string;

  /** La elige el dueño: mínimo 8 caracteres y 72 bytes como máximo (`errorDeClave`). */
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  clave!: string;
}

/** `POST /api/registro`: el dueño crea su cuenta y su negocio (spec §4.1). */
export class RegistroDto {
  @IsDefined()
  @ValidateNested()
  @Type(() => NegocioRegistroDto)
  negocio!: NegocioRegistroDto;

  @IsDefined()
  @ValidateNested()
  @Type(() => DuenoRegistroDto)
  dueno!: DuenoRegistroDto;
}

/** Lo que responde un registro correcto (sin sesión: el dueño entra por el login). */
export class RegistroRespuestaDto {
  idNegocio!: number;

  /** El login del dueño (su correo, en minúsculas). */
  usuario!: string;
}

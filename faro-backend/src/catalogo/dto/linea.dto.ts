import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { PaginacionDto } from '@common/dto/paginacion.dto';
import { aBooleano, recortar } from './comunes.dto';

export class LineaDto {
  idLinea!: number;
  nombre!: string;
  activa!: boolean;
}

export class CrearLineaDto {
  @Transform(recortar)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre!: string;
}

export class ActualizarLineaDto extends CrearLineaDto {}

export class FiltroLineasDto extends PaginacionDto {
  /** Parte del nombre. */
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(100)
  q?: string;

  /** Por defecto, solo las activas. */
  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  incluirInactivas?: boolean;
}

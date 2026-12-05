import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

const recortar = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CuentaCategoriaDto {
  idCuenta!: number;

  /** Código contable de la subcuenta (`5.2.1.NN`). */
  codigo!: string;

  nombre!: string;
}

export class CategoriaGastoDto {
  idCategoriaGasto!: number;

  nombre!: string;

  activa!: boolean;

  cuenta!: CuentaCategoriaDto;
}

export class CrearCategoriaGastoDto {
  @Transform(recortar)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre!: string;
}

export class ActualizarCategoriaGastoDto {
  @Transform(recortar)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nombre!: string;
}

export class FiltroCategoriasGastoDto {
  /** Por defecto, solo las activas. */
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  incluirInactivas?: boolean;
}

import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginacionDto } from '@common/dto/paginacion.dto';
import {
  ContactoPersonaDto,
  PersonaNuevaDto,
} from '@seguridad/persona/dto/persona.dto';
import { TipoDocumento, TipoPersona } from '@seguridad/entities/persona.entity';
import { aBooleano, recortar } from './comunes.dto';

export class ProveedorDto {
  idProveedor!: number;
  idPersona!: number;
  /** Nombre completo o razón social. */
  nombre!: string;
  tipo!: TipoPersona;
  tipoDocumento!: TipoDocumento | null;
  documento!: string | null;
  correo!: string | null;
  telefono!: string | null;
  notas!: string | null;
  activo!: boolean;
}

/** Una persona buscada para el formulario de proveedor. */
export class PersonaParaProveedorDto {
  idPersona!: number;
  nombre!: string;
  tipo!: TipoPersona;
  tipoDocumento!: TipoDocumento | null;
  documento!: string | null;
  correo!: string | null;
  telefono!: string | null;
  /** Ya es un proveedor activo: no puede darse de alta otra vez. */
  esProveedor!: boolean;
}

/** `idPersona` (una persona existente) **o** `persona` (una nueva): uno solo. */
export class CrearProveedorDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idPersona?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => PersonaNuevaDto)
  persona?: PersonaNuevaDto;

  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(500)
  notas?: string;
}

export class ActualizarProveedorDto {
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(500)
  notas?: string;

  /** Nombre y contacto de la persona; el documento no cambia. */
  @IsOptional()
  @ValidateNested()
  @Type(() => ContactoPersonaDto)
  persona?: ContactoPersonaDto;
}

export class FiltroProveedoresDto extends PaginacionDto {
  /** Documento o nombre de la persona. */
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  incluirInactivos?: boolean;
}

import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginacionDto } from '@common/dto/paginacion.dto';
import { EVENTOS_BITACORA } from '@seguridad/constants/eventos-bitacora';
import {
  ESTADOS_NEGOCIO,
  type EstadoNegocio,
} from '../../entities/negocio.entity';
import type { MetodoValuacion } from '../../constants/plataforma.constants';

const recortar = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** Largo del motivo (D16): una frase, no un documento. */
export const MAX_MOTIVO = 300;

export class FiltroNegociosDto extends PaginacionDto {
  @IsOptional()
  @IsIn(ESTADOS_NEGOCIO)
  estado?: EstadoNegocio;

  /** Parte del nombre o del NIT. */
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(100)
  q?: string;
}

/** Motivo **opcional** (activar, desbloquear). */
export class MotivoOpcionalDto {
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(MAX_MOTIVO)
  motivo?: string;
}

/** Motivo **obligatorio** (suspender). */
export class MotivoObligatorioDto {
  @Transform(recortar)
  @IsString()
  @IsNotEmpty({ message: 'El motivo es obligatorio.' })
  @MaxLength(MAX_MOTIVO)
  motivo!: string;
}

/**
 * Reautenticación del admin (A1): el código **actual** de su app (6 dígitos) o uno de respaldo.
 * Se verifica con `SegundoFactorService`; un fallo responde 400 y suma al bloqueo.
 */
export class RestablecerClaveDuenoDto extends MotivoOpcionalDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  codigo!: string;
}

export class Restablecer2faDuenoDto extends MotivoObligatorioDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  codigo!: string;
}

/** La clave temporal se entrega una sola vez (pregunta 2); el dueño debe cambiarla al entrar. */
export class ClaveTemporalDto {
  claveTemporal!: string;
}

export class FiltroBitacoraPlataformaDto extends PaginacionDto {
  /** Un evento de `EVENTOS_BITACORA`. */
  @IsOptional()
  @IsString()
  @IsIn(Object.values(EVENTOS_BITACORA))
  evento?: string;

  /** El negocio afectado (solo las acciones del admin llevan uno). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idNegocio?: number;

  /** `AAAA-MM-DD`, inclusivo, en la zona horaria del sistema. */
  @IsOptional()
  @IsISO8601({ strict: true })
  desde?: string;

  /** `AAAA-MM-DD`, inclusivo, en la zona horaria del sistema. */
  @IsOptional()
  @IsISO8601({ strict: true })
  hasta?: string;
}

export class DuenoDto {
  idUsuario!: number;
  usuario!: string;
  nombre!: string;
  /** `false` si la cuenta del dueño está desactivada. */
  activo!: boolean;
  bloqueado!: boolean;
  dosFactores!: boolean;
}

export class RegimenDeNegocioDto {
  codigo!: string;
  nombre!: string;
  /** `AAAA-MM-DD`. */
  desde!: string;
}

/** Datos de **cuenta** del negocio: nada de ventas, productos ni montos (spec §2). */
export class NegocioAdminDto {
  idNegocio!: number;
  nombre!: string;
  nit!: string | null;
  estado!: EstadoNegocio;
  fechaRegistro!: Date;
  /** `AAAA-MM-DD`. */
  fechaInicio!: string;
  metodoValuacion!: MetodoValuacion;
  regimen!: RegimenDeNegocioDto | null;
  usuariosActivos!: number;
  dueno!: DuenoDto | null;
}

export class PaginaNegociosDto {
  items!: NegocioAdminDto[];
  total!: number;
  pagina!: number;
  tamano!: number;
}

export class RegistroBitacoraPlataformaDto {
  id!: number;
  fecha!: Date;
  evento!: string;
  usuario!: { id: number; nombre: string } | null;
  /** El negocio afectado; `null` en lo que pasa antes de tener negocio. */
  idNegocio!: number | null;
  /** Nombre del negocio afectado (dato de cuenta); `null` sin negocio. */
  negocio!: string | null;
  ip!: string | null;
  detalle!: Record<string, unknown> | null;
  url!: string | null;
  metodo!: string | null;
}

export class PaginaBitacoraPlataformaDto {
  items!: RegistroBitacoraPlataformaDto[];
  total!: number;
  pagina!: number;
  tamano!: number;
}

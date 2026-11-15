import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Min,
} from 'class-validator';
import { PaginacionDto } from '@common/dto/paginacion.dto';
import { UsuarioBitacoraDto } from './filtro-bitacora.dto';
import { MODULOS } from '../permiso/constants/modulos';

/**
 * Filtros de `GET /api/bitacora/actividad` (decisión 115). El negocio sale del
 * contexto, nunca de aquí.
 */
export class FiltroBitacoraActividadDto extends PaginacionDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idUsuario?: number;

  /** Código de `MODULOS` que pidió `@RequierePermiso`. */
  @IsOptional()
  @IsString()
  @IsIn(Object.values(MODULOS))
  modulo?: string;

  /** `AAAA-MM-DD`, inclusivo, en la zona horaria del sistema. */
  @IsOptional()
  @IsISO8601({ strict: true })
  desde?: string;

  /** `AAAA-MM-DD`, inclusivo, en la zona horaria del sistema. */
  @IsOptional()
  @IsISO8601({ strict: true })
  hasta?: string;

  /**
   * Nº de solicitud completo o sus primeros caracteres (al menos 8, los que
   * muestra el aviso). Solo hexadecimal y guiones: `%` y `_` no llegan al `LIKE`.
   */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(/^[0-9a-f-]{8,36}$/, {
    message:
      'idSolicitud debe tener entre 8 y 36 caracteres hexadecimales o guiones',
  })
  idSolicitud?: string;
}

export class RegistroActividadDto {
  id!: number;
  fecha!: Date;
  /** `null` si el pedido no tenía sesión. */
  usuario!: UsuarioBitacoraDto | null;
  metodo!: string;
  /** Ruta sin el texto de consulta. */
  ruta!: string;
  modulo!: string | null;
  opcion!: string | null;
  estadoHttp!: number;
  ip!: string | null;
  idSolicitud!: string;
}

export class PaginaActividadDto {
  items!: RegistroActividadDto[];
  total!: number;
  pagina!: number;
  tamano!: number;
}

import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { MOTIVO_ANULACION_MAX } from '@common/utils/anulacion.util';
import { FORMATO_MES } from '@contabilidad/utils/mes-contable';
import type { CriterioProrrateo } from '@plataforma/constants/plataforma.constants';

const MENSAJE_MES = 'El mes debe ser AAAA-MM.';

/** El mes que se cierra: debe ser el siguiente a cerrar (decisión 218). */
export class CerrarMesDto {
  @ApiProperty({ example: '2026-11' })
  @Matches(FORMATO_MES, { message: MENSAJE_MES })
  mes!: string;
}

export class ReabrirMesDto extends CerrarMesDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Indique el motivo de la reapertura' })
  @MaxLength(MOTIVO_ANULACION_MAX)
  motivo!: string;
}

export class UsuarioDelCierreDto {
  idUsuario!: number;
  nombre!: string;
}

export class MesDelCierreDto {
  mes!: string;
  /** `SIN_MOVIMIENTOS`: el mes no tiene periodo (nadie registró nada); se cierra igual (140). */
  @ApiProperty({ enum: ['ABIERTO', 'CERRADO', 'SIN_MOVIMIENTOS'] })
  estado!: 'ABIERTO' | 'CERRADO' | 'SIN_MOVIMIENTOS';
  fechaCierre!: string | null;
  usuarioCierre!: UsuarioDelCierreDto | null;
  fechaReapertura!: string | null;
  usuarioReapertura!: UsuarioDelCierreDto | null;
  motivoReapertura!: string | null;
  /** Es el siguiente a cerrar y ya terminó (decisión 216). */
  cerrable!: boolean;
  /** Es el último cerrado. */
  reabrible!: boolean;
}

export class ResumenDelCierreDto {
  criterio!: CriterioProrrateo;
  gastoTotal!: string;
  gastoSinAsignar!: string;
  cantidadProductos!: number;
  ventaNeta!: string;
  margenContribucion!: string;
  utilidadNeta!: string;
}

export class CierreDto {
  periodo!: MesDelCierreDto;
  /** Solo al cerrar. */
  resumen!: ResumenDelCierreDto | null;
}

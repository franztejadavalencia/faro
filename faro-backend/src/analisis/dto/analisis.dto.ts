import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import { FORMATO_MES } from '@contabilidad/utils/mes-contable';
import type { CriterioProrrateo } from '@plataforma/constants/plataforma.constants';

const MENSAJE_MES = 'El mes debe ser AAAA-MM.';

export const LIMITE_RANKING_POR_DEFECTO = 5;
export const LIMITE_RANKING_MAXIMO = 50;

/**
 * Lo que revela el costo (decisión 49, D14 respuesta 3): se omite sin `ver_costos`, también en
 * líneas, totales y ranking. Con VN y UN se despejaría el costo, por eso van juntos.
 */
export const CAMPOS_DE_COSTO = [
  'costoVenta',
  'perdidaInventario',
  'margenContribucion',
  'mcPorcentaje',
  'utilidadNeta',
  'resultadoNegocio',
] as const;

export class FiltroEstadoResultadosDto {
  /** `AAAA-MM`; por defecto, el mes en curso. */
  @IsOptional()
  @Matches(FORMATO_MES, { message: MENSAJE_MES })
  mes?: string;
}

export class FiltroRankingDto extends FiltroEstadoResultadosDto {
  /** Cuántos entran en cada lista (los que más ganan y los que más pierden). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(LIMITE_RANKING_MAXIMO)
  limite?: number;
}

export type ResultadoDeUtilidad = 'GANA' | 'PIERDE' | 'NEUTRO';

/** Los valores de un producto o una línea en el mes (spec §5.3 a §5.5). */
export class ValoresDto {
  unidades!: string;
  ventaNeta!: string;
  costoVenta!: string;
  perdidaInventario!: string;
  margenContribucion!: string;
  /** MC / VN en %; `null` sin ventas. */
  mcPorcentaje!: string | null;
  gastoAsignado!: string;
  utilidadNeta!: string;
  @ApiProperty({ enum: ['GANA', 'PIERDE', 'NEUTRO'] })
  resultado!: ResultadoDeUtilidad;
}

export class ProductoResultadoDto extends ValoresDto {
  idProducto!: number;
  codigo!: string;
  nombre!: string;
  /** La línea al cerrar (mes cerrado) o la actual (preliminar). */
  idLinea!: number;
  linea!: string;
}

export class LineaResultadoDto extends ValoresDto {
  idLinea!: number;
  nombre!: string;
  cantidadProductos!: number;
}

export class TotalesResultadoDto extends ValoresDto {
  /** G: Σ de los gastos de operación del mes. */
  gastoTotal!: string;
  gastoSinAsignar!: string;
  /** Σ UN − G sin asignar = Σ MC − G: se compara con el resultado contable. */
  resultadoNegocio!: string;
}

export class EstadoResultadosDto {
  mes!: string;
  @ApiProperty({ enum: ['CERRADO', 'PRELIMINAR'] })
  estado!: 'CERRADO' | 'PRELIMINAR';
  @ApiProperty({ enum: ['PORCENTAJE_VENTAS', 'UNIDADES', 'MANUAL_LINEA'] })
  criterio!: CriterioProrrateo;
  /** Textos sin montos; solo en la vista preliminar. */
  avisos!: string[];
  productos!: ProductoResultadoDto[];
  lineas!: LineaResultadoDto[];
  totales!: TotalesResultadoDto;
}

class PosicionDto {
  posicion!: number;
  ventaNeta!: string;
  margenContribucion!: string;
  gastoAsignado!: string;
  utilidadNeta!: string;
}

export class RankingProductoDto extends PosicionDto {
  idProducto!: number;
  codigo!: string;
  nombre!: string;
  linea!: string;
}

export class RankingLineaDto extends PosicionDto {
  idLinea!: number;
  nombre!: string;
}

export class RankingProductosDto {
  gana!: RankingProductoDto[];
  pierde!: RankingProductoDto[];
}
export class RankingLineasDto {
  gana!: RankingLineaDto[];
  pierde!: RankingLineaDto[];
}

export class RankingDto {
  mes!: string;
  @ApiProperty({ enum: ['CERRADO', 'PRELIMINAR'] })
  estado!: 'CERRADO' | 'PRELIMINAR';
  avisos!: string[];
  limite!: number;
  productos!: RankingProductosDto;
  lineas!: RankingLineasDto;
}

export const MESES_DASHBOARD_POR_DEFECTO = 6;
export const MESES_DASHBOARD_MAXIMO = 12;

export class FiltroDashboardDto {
  /** Último mes de la serie, `AAAA-MM`; por defecto, el mes en curso. */
  @IsOptional()
  @Matches(FORMATO_MES, { message: MENSAJE_MES })
  hasta?: string;

  /** Cuántos meses (de 1 a 12) terminan en `hasta`; se recorta en el mes de `fecha_inicio`. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MESES_DASHBOARD_MAXIMO)
  meses?: number;
}

/** Cambio contra el mes anterior: absoluto y en % (sobre el valor absoluto del anterior). */
export class VariacionDto {
  absoluta!: string;
  /** `null` si el mes anterior vale 0. */
  porcentaje!: string | null;
}

export class VariacionDelMesDto {
  ventaNeta!: VariacionDto;
  margenContribucion!: VariacionDto;
  resultadoNegocio!: VariacionDto;
}

export class RegimenDelMesDto {
  @ApiProperty({ enum: ['GENERAL', 'SIMPLIFICADO'] })
  codigo!: string;
  nombre!: string;
}

/** Los totales del negocio en un mes de la serie. */
export class MesDelDashboardDto {
  mes!: string;
  @ApiProperty({ enum: ['CERRADO', 'PRELIMINAR'] })
  estado!: 'CERRADO' | 'PRELIMINAR';
  /** Textos sin montos; solo en un mes preliminar. */
  avisos!: string[];
  regimen!: RegimenDelMesDto | null;
  /** El mes en que empieza un régimen nuevo (no el de `fecha_inicio`): spec §5.1. */
  cambioDeRegimen!: boolean;
  unidades!: string;
  ventaNeta!: string;
  costoVenta!: string;
  margenContribucion!: string;
  mcPorcentaje!: string | null;
  gastoTotal!: string;
  gastoSinAsignar!: string;
  /** Σ UN_i. */
  utilidadNeta!: string;
  /** Σ UN − G sin asignar = resultado contable del mes. */
  resultadoNegocio!: string;
  /** Contra el mes anterior; `null` solo en el mes de `fecha_inicio`. */
  variacion!: VariacionDelMesDto | null;
}

export class DashboardDto {
  desde!: string;
  hasta!: string;
  /** Del más antiguo al más reciente, sin huecos. */
  meses!: MesDelDashboardDto[];
}

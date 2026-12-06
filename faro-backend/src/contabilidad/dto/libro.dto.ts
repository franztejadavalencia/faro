import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  Matches,
  Min,
} from 'class-validator';
import { PaginaDe, PaginacionDto } from '@common/dto/paginacion.dto';
import { TIPOS_ASIENTO, TipoAsiento } from '../constants/asiento.constants';
import type {
  NaturalezaCuenta,
  TipoCuenta,
} from '../constants/plan-cuentas.constants';
import { FORMATO_MES } from '../utils/mes-contable';

export const MENSAJE_MES = 'El mes debe ser AAAA-MM.';

export class CuentaDelPlanDto {
  idCuenta!: number;
  codigo!: string;
  nombre!: string;
  tipo!: TipoCuenta;
  naturaleza!: NaturalezaCuenta;
  usaAuxiliarProducto!: boolean;
  idCuentaPadre!: number | null;
  /** Tiene subcuentas (la `5.2.1`): no recibe movimientos. */
  esAgrupadora!: boolean;
}

export class FiltroDiarioDto extends PaginacionDto {
  /** `AAAA-MM`; por defecto, el mes en curso. */
  @IsOptional()
  @Matches(FORMATO_MES, { message: MENSAJE_MES })
  mes?: string;

  @ApiProperty({ enum: TIPOS_ASIENTO, required: false })
  @IsOptional()
  @IsIn(TIPOS_ASIENTO)
  tipo?: TipoAsiento;
}

export class FiltroMayorDto extends PaginacionDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idCuenta!: number;

  /** El mayor auxiliar de un producto (solo en una cuenta con auxiliar). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idProducto?: number;

  /** Por defecto, el primer día del mes en curso. */
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'desde debe ser AAAA-MM-DD.' })
  desde?: string;

  /** Por defecto, hoy. */
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'hasta debe ser AAAA-MM-DD.' })
  hasta?: string;
}

export class ReferenciaDto {
  idCuenta!: number;
  codigo!: string;
  nombre!: string;
}

export class ProductoDelAsientoDto {
  idProducto!: number;
  codigo!: string;
  nombre!: string;
}

/** El documento del asiento (`null` en uno manual). */
export class DocumentoDelAsientoDto {
  @ApiProperty({ enum: ['COMPRA', 'VENTA', 'GASTO', 'AJUSTE_INVENTARIO'] })
  tipo!: 'COMPRA' | 'VENTA' | 'GASTO' | 'AJUSTE_INVENTARIO';
  id!: number;
  numero!: number;
}

export class LineaDelDiarioDto {
  cuenta!: ReferenciaDto;
  producto!: ProductoDelAsientoDto | null;
  debe!: string;
  haber!: string;
}

export class AsientoDelDiarioDto {
  idAsiento!: number;
  numero!: number;
  fecha!: string;
  glosa!: string;
  @ApiProperty({ enum: TIPOS_ASIENTO })
  tipo!: TipoAsiento;
  documento!: DocumentoDelAsientoDto | null;
  asientoRevertido!: { idAsiento: number; numero: number } | null;
  lineas!: LineaDelDiarioDto[];
}

export class ResumenDiarioDto {
  cantidadAsientos!: number;
  totalDebe!: string;
  totalHaber!: string;
}

export class DiarioDto implements PaginaDe<AsientoDelDiarioDto> {
  mes!: string;
  items!: AsientoDelDiarioDto[];
  total!: number;
  pagina!: number;
  tamano!: number;
  resumen!: ResumenDiarioDto;
}

export class MovimientoDelMayorDto {
  idAsientoDetalle!: number;
  idAsiento!: number;
  numero!: number;
  fecha!: string;
  glosa!: string;
  documento!: DocumentoDelAsientoDto | null;
  producto!: ProductoDelAsientoDto | null;
  debe!: string;
  haber!: string;
  /** Acumulado en el sentido de la naturaleza (decisión 214). */
  saldo!: string;
}

export class MayorDto implements PaginaDe<MovimientoDelMayorDto> {
  cuenta!: CuentaDelPlanDto;
  producto!: ProductoDelAsientoDto | null;
  desde!: string;
  hasta!: string;
  /** El saldo antes de `desde`: desde siempre o desde el 1 de enero (decisión 214). */
  saldoAnterior!: string;
  items!: MovimientoDelMayorDto[];
  total!: number;
  pagina!: number;
  tamano!: number;
  totales!: { debe: string; haber: string; saldoFinal: string };
}

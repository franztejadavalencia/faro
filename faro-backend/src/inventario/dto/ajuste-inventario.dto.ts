import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginacionDto } from '@common/dto/paginacion.dto';
import { aBooleano, MensajeNumero, recortar } from '@catalogo/dto/comunes.dto';
import { FORMATO_CANTIDAD, FORMATO_COSTO } from '@catalogo/utils/numeros';
import type { UnidadProducto } from '@catalogo/entities/producto.entity';
import type { UsuarioAnulacion } from '@seguridad/utils/usuario-anulacion';
import {
  SignoAjuste,
  TIPOS_AJUSTE,
  TipoAjuste,
} from '../constants/inventario.constants';

/** Líneas por ajuste: el inicial en tandas (decisión 178) no necesita más. */
export const MAX_LINEAS_AJUSTE = 500;

export class LineaAjusteNuevaDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idProducto!: number;

  /** La cantidad a mover; en un `CONTEO`, la **cantidad contada** (decisión 199). */
  @IsString()
  @Matches(FORMATO_CANTIDAD, { message: MensajeNumero.cantidad })
  cantidad!: string;

  /**
   * Obligatorio en el `INICIAL`. En una entrada sin él va el costo vigente (decisión 201); en una
   * salida no se usa (la valuación da el costo).
   */
  @IsOptional()
  @IsString()
  @Matches(FORMATO_COSTO, { message: MensajeNumero.costo })
  costoUnitario?: string;
}

export class CrearAjusteDto {
  @IsIn(TIPOS_AJUSTE)
  tipo!: TipoAjuste;

  /** No va en el `INICIAL`: toma la `fecha_inicio` del negocio (decisión 178). */
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'La fecha debe ser AAAA-MM-DD.' })
  fecha?: string;

  @Transform(recortar)
  @IsString()
  @IsNotEmpty({ message: 'Indique el motivo del ajuste.' })
  @MaxLength(500)
  motivo!: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'El ajuste necesita al menos una línea.' })
  @ArrayMaxSize(MAX_LINEAS_AJUSTE)
  @ValidateNested({ each: true })
  @Type(() => LineaAjusteNuevaDto)
  lineas!: LineaAjusteNuevaDto[];
}

export class FiltroAjustesDto extends PaginacionDto {
  /** Por defecto, el primer día del mes en curso. */
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'desde debe ser AAAA-MM-DD.' })
  desde?: string;

  /** Por defecto, hoy. */
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'hasta debe ser AAAA-MM-DD.' })
  hasta?: string;

  @IsOptional()
  @IsIn(TIPOS_AJUSTE)
  tipo?: TipoAjuste;

  /** Por defecto solo los no anulados. */
  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  incluirAnulados?: boolean;
}

export class LineaAjusteDto {
  idAjusteInventarioDetalle!: number;
  idProducto!: number;
  codigo!: string;
  nombre!: string;
  /** Para mostrar la cantidad por su unidad: entera en `UNIDAD`, 3 decimales en el resto. */
  unidad!: UnidadProducto;
  signo!: SignoAjuste;
  /** 3 decimales. */
  cantidad!: string;
  /** 4 decimales; se omite sin `ajustes_inventario.ver_costos`. */
  costoUnitario?: string;
  /** 2 decimales; se omite sin `ajustes_inventario.ver_costos`. */
  valor?: string;
}

export class AjusteResumenDto {
  idAjusteInventario!: number;
  numero!: number;
  fecha!: string;
  tipo!: TipoAjuste;
  motivo!: string;
  cantidadLineas!: number;
  /** Σ valores (2 decimales); se omite sin `ajustes_inventario.ver_costos`. */
  totalValor?: string;
  anulado!: boolean;
  motivoAnulacion!: string | null;
  usuarioAnulacion!: UsuarioAnulacion | null;
}

export class AjusteDto extends AjusteResumenDto {
  lineas!: LineaAjusteDto[];
}

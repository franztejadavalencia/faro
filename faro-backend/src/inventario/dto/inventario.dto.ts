import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginacionDto } from '@common/dto/paginacion.dto';
import { aBooleano, recortar } from '@catalogo/dto/comunes.dto';
import type { UnidadProducto } from '@catalogo/entities/producto.entity';
import type { TipoKardex } from '../constants/inventario.constants';

export class FiltroStockDto extends PaginacionDto {
  /** Parte del código o del nombre. */
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idLinea?: number;

  /** Solo los productos con stock bajo el mínimo (spec §4.5). */
  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  soloBajoMinimo?: boolean;
}

export class StockProductoDto {
  idProducto!: number;
  codigo!: string;
  nombre!: string;
  /** Para mostrar la cantidad por su unidad: entera en `UNIDAD`, 3 decimales en el resto. */
  unidad!: UnidadProducto;
  linea!: { idLinea: number; nombre: string };
  /** 3 decimales, en la sucursal principal. */
  stock!: string;
  stockMinimo!: string;
  /** `stock < stock_minimo`. */
  bajoMinimo!: boolean;
  /** 4 decimales; se omite sin `inventario.ver_costos`. */
  costoPromedio?: string;
  /** 2 decimales; se omite sin `inventario.ver_costos`. */
  valor?: string;
}

export class StockValoradoDto {
  items!: StockProductoDto[];
  total!: number;
  pagina!: number;
  tamano!: number;
  /** Valor del inventario de **todo** el filtro; se omite sin `inventario.ver_costos`. */
  totalValor?: string;
}

export class FiltroKardexDto extends PaginacionDto {
  /** Por defecto, el primer día del mes en curso. */
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'desde debe ser AAAA-MM-DD.' })
  desde?: string;

  /** Por defecto, hoy. */
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'hasta debe ser AAAA-MM-DD.' })
  hasta?: string;
}

export class DocumentoKardexDto {
  tipo!: 'COMPRA' | 'VENTA' | 'AJUSTE_INVENTARIO';
  id!: number;
  numero!: number;
}

export class MovimientoKardexDto {
  idKardexMovimiento!: number;
  fecha!: string;
  tipo!: TipoKardex;
  /** La fila revierte otra (una anulación). */
  esAnulacion!: boolean;
  documento!: DocumentoKardexDto;
  cantidad!: string;
  /** Se omite sin `inventario.ver_costos`. */
  costoUnitario?: string;
  /** Se omite sin `inventario.ver_costos`. */
  valor?: string;
  saldoCantidad!: string;
  /** Se omite sin `inventario.ver_costos`. */
  saldoValor?: string;
}

export class KardexDto {
  producto!: {
    idProducto: number;
    codigo: string;
    nombre: string;
    unidad: UnidadProducto;
  };
  desde!: string;
  hasta!: string;
  /** El saldo antes de `desde` (la valor se omite sin `ver_costos`). */
  saldoAnterior!: { cantidad: string; valor?: string };
  items!: MovimientoKardexDto[];
  total!: number;
  pagina!: number;
  tamano!: number;
}

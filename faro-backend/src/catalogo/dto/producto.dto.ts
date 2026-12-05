import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginacionDto } from '@common/dto/paginacion.dto';
import { UNIDADES_PRODUCTO, UnidadProducto } from '../entities/producto.entity';
import { FORMATO_CANTIDAD, FORMATO_MONTO } from '../utils/numeros';
import { aBooleano, MensajeNumero, recortar } from './comunes.dto';

export class LineaDeProductoDto {
  idLinea!: number;
  nombre!: string;
  activa!: boolean;
}

export class ProductoDto {
  idProducto!: number;
  codigo!: string;
  nombre!: string;
  unidad!: UnidadProducto;
  /** Precio al público con impuestos incluidos: string con 2 decimales. */
  precioVenta!: string;
  /** String con 3 decimales. */
  stockMinimo!: string;
  activo!: boolean;
  linea!: LineaDeProductoDto;
  /** Cantidad en la sucursal principal (3 decimales). Visible sin `ver_costos` (decisión 197). */
  stock!: string;
  /** Costo promedio (4 decimales). Se omite sin `productos.ver_costos`. */
  costoPromedio?: string;
  /** Valor del inventario (2 decimales). Se omite sin `productos.ver_costos`. */
  valor?: string;
}

export class CrearProductoDto {
  @Transform(recortar)
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  codigo!: string;

  @Transform(recortar)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nombre!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  idLinea!: number;

  @IsOptional()
  @IsIn(UNIDADES_PRODUCTO)
  unidad?: UnidadProducto;

  @IsString()
  @Matches(FORMATO_MONTO, { message: MensajeNumero.monto })
  precioVenta!: string;

  @IsOptional()
  @IsString()
  @Matches(FORMATO_CANTIDAD, { message: MensajeNumero.cantidad })
  stockMinimo?: string;
}

export class ActualizarProductoDto extends PartialType(CrearProductoDto) {}

export class FiltroProductosDto extends PaginacionDto {
  /** Parte del código o del nombre (la búsqueda del POS). */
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

  /** Por defecto, solo los activos. */
  @IsOptional()
  @Transform(aBooleano)
  @IsBoolean()
  incluirInactivos?: boolean;
}

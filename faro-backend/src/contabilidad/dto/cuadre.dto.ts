import { IsOptional, Matches } from 'class-validator';
import { FORMATO_MES } from '../utils/mes-contable';
import { MENSAJE_MES, ProductoDelAsientoDto } from './libro.dto';

export class FiltroCuadreDto {
  /** `AAAA-MM`; por defecto, el mes en curso. */
  @IsOptional()
  @Matches(FORMATO_MES, { message: MENSAJE_MES })
  mes?: string;
}

/** Los valores del mes de un producto, leídos de sus auxiliares (spec §5.3 y §5.10). */
export class ResultadoDeProductoDto {
  producto!: ProductoDelAsientoDto;
  ventas!: string;
  it!: string;
  ventaNeta!: string;
  costoVenta!: string;
  perdidas!: string;
  sobrantes!: string;
  perdidaInventario!: string;
  margenContribucion!: string;
}

export class DiferenciaDeInventarioDto {
  producto!: ProductoDelAsientoDto | null;
  contable!: string;
  kardex!: string;
  diferencia!: string;
}

export class CuadreDto {
  mes!: string;
  desde!: string;
  hasta!: string;
  /** Las tres igualdades se cumplen: el cierre (D13) lo exige. */
  cuadra!: boolean;
  igualdades!: {
    /** Σ Inventario[i] = cuenta Inventario = stock valorado del kardex, al fin del mes. */
    inventario: {
      auxiliares: string;
      cuenta: string;
      kardex: string;
      diferencias: DiferenciaDeInventarioDto[];
      cuadra: boolean;
    };
    /** Σ Ventas[i] = cuenta Ventas, del mes. */
    ventas: { auxiliares: string; cuenta: string; cuadra: boolean };
    /** Σ MC_i − G = ingresos − costos − gastos del mes (decisión 213). */
    resultado: {
      utilidadProductos: string;
      resultadoContable: string;
      cuadra: boolean;
    };
  };
  porProducto!: ResultadoDeProductoDto[];
  /** G: Σ de las subcuentas de gastos de operación (spec §5.4). */
  gastos!: string;
  resultadoContable!: string;
}

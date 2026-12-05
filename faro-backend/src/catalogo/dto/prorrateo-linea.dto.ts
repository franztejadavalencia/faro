import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsString,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';
import { FORMATO_PORCENTAJE } from '../utils/numeros';
import { MensajeNumero } from './comunes.dto';

export class PorcentajeLineaEntradaDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  idLinea!: number;

  /** String con hasta 2 decimales (`"33.33"`). */
  @IsString()
  @Matches(FORMATO_PORCENTAJE, { message: MensajeNumero.porcentaje })
  porcentaje!: string;
}

/** Reemplaza el juego completo de porcentajes (decisión 175). */
export class GuardarProrrateoLineasDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => PorcentajeLineaEntradaDto)
  porcentajes!: PorcentajeLineaEntradaDto[];
}

export class PorcentajeLineaDto {
  idLinea!: number;
  linea!: string;
  /** String con 2 decimales. */
  porcentaje!: string;
}

export class ProrrateoLineasDto {
  porcentajes!: PorcentajeLineaDto[];
  /** Σ de los porcentajes, string con 2 decimales. */
  suma!: string;
  /** `suma = 100`: el cierre con `MANUAL_LINEA` lo exige (decisión 143). */
  completo!: boolean;
}

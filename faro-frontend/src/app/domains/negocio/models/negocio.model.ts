import { CodigoRegimen, RegimenTributario } from './regimen.model';

/** Espejo de `plataforma/dto/negocio.dto.ts` (decisiones 8, 59 y 161). */
export type MetodoValuacion = 'PPP' | 'PEPS';

/** Criterio de prorrateo de los gastos indirectos (spec §5.4, decisión 9). */
export type CriterioProrrateo =
  'PORCENTAJE_VENTAS' | 'UNIDADES' | 'MANUAL_LINEA';

/** Un régimen del historial del negocio: el del catálogo y el día 1 desde el que rige. */
export interface RegimenVigente extends RegimenTributario {
  /** `AAAA-MM-DD`, siempre día 1. */
  fechaDesde: string;
}

export interface Negocio {
  idNegocio: number;
  nombre: string;
  nit: string | null;
  /** Fijo desde el registro (decisión 8). */
  metodoValuacion: MetodoValuacion;
  criterioProrrateo: CriterioProrrateo;
  /** Día 1 del mes de inicio; fijo (decisión 59). */
  fechaInicio: string;
  /** Régimen vigente hoy. */
  regimenVigente: RegimenVigente;
}

/** `PATCH /negocio`: solo lo que cambia; `nit: null` lo borra. No lleva valuación ni fecha de inicio. */
export interface ActualizarNegocio {
  nombre?: string;
  nit?: string | null;
  criterioProrrateo?: CriterioProrrateo;
}

export interface CambiarRegimen {
  regimen: CodigoRegimen;
  /** Día 1 de un mes abierto, sin pasar del actual. */
  fechaDesde: string;
}

export interface PorcentajeLinea {
  idLinea: number;
  linea: string;
  /** Texto con 2 decimales. */
  porcentaje: string;
}

/** `GET`/`PUT /negocio/prorrateo-lineas` (decisiones 143 y 175). */
export interface ProrrateoLineas {
  porcentajes: PorcentajeLinea[];
  /** Σ de los porcentajes, con 2 decimales. */
  suma: string;
  /** `suma = 100`: el cierre con `MANUAL_LINEA` lo exige. */
  completo: boolean;
}

export interface GuardarProrrateoLineas {
  porcentajes: { idLinea: number; porcentaje: string }[];
}

import { Decimal } from 'decimal.js';
import type { CodigoRegimen } from '@plataforma/constants/plataforma.constants';
import type { TotalesDelNegocio } from './estado-resultados';

/**
 * La serie mensual del dashboard (spec §4.10, D15), pura: variación mes contra mes y marca del
 * régimen. Los meses son `AAAA-MM`.
 */

/** `AAAA-MM` desplazado `delta` meses. */
export function sumarMeses(mes: string, delta: number): string {
  const indice = Number(mes.slice(0, 4)) * 12 + (Number(mes.slice(5, 7)) - 1);
  const nuevo = indice + delta;
  return `${Math.floor(nuevo / 12)}-${String((nuevo % 12) + 1).padStart(2, '0')}`;
}

/** Los meses de `desde` a `hasta`, ambos incluidos. */
export function mesesDe(desde: string, hasta: string): string[] {
  const meses: string[] = [];
  for (let m = desde; m <= hasta; m = sumarMeses(m, 1)) meses.push(m);
  return meses;
}

export interface Variacion {
  /** actual − anterior. */
  absoluta: Decimal;
  /** (actual − anterior) / |anterior| × 100, 2 decimales; `null` si el anterior es 0 (A2). */
  porcentaje: Decimal | null;
}

/**
 * El % va sobre el **valor absoluto** del anterior: de −100 a 50, +150 % (mejora), no −150 %.
 */
export function variacionDe(actual: Decimal, anterior: Decimal): Variacion {
  const absoluta = actual.minus(anterior);
  return {
    absoluta,
    porcentaje: anterior.isZero()
      ? null
      : absoluta.div(anterior.abs()).times(100).toDecimalPlaces(2),
  };
}

export interface VariacionDelMes {
  ventaNeta: Variacion;
  margenContribucion: Variacion;
  resultadoNegocio: Variacion;
}

export const variacionDelMes = (
  actual: TotalesDelNegocio,
  anterior: TotalesDelNegocio,
): VariacionDelMes => ({
  ventaNeta: variacionDe(actual.ventaNeta, anterior.ventaNeta),
  margenContribucion: variacionDe(
    actual.margenContribucion,
    anterior.margenContribucion,
  ),
  resultadoNegocio: variacionDe(
    actual.resultadoNegocio,
    anterior.resultadoNegocio,
  ),
});

/** Una fila del historial de régimen (`negocio_regimen`), `fechaDesde` siempre día 1. */
export interface RegimenDelHistorial {
  fechaDesde: string;
  codigo: CodigoRegimen;
  nombre: string;
}

/** El régimen que rige en `mes`: el último con `fechaDesde` hasta el día 1 de ese mes. */
export function regimenDelMes(
  historial: readonly RegimenDelHistorial[],
  mes: string,
): RegimenDelHistorial | null {
  return (
    [...historial]
      .filter((r) => r.fechaDesde.slice(0, 7) <= mes)
      .sort((a, b) => a.fechaDesde.localeCompare(b.fechaDesde))
      .at(-1) ?? null
  );
}

/**
 * `true` si en `mes` empieza un régimen nuevo: una fila del historial con `fechaDesde` en ese mes
 * que no es la inicial (la del mes de `fecha_inicio`). Sale del historial, no de la fila anterior de
 * la serie: un cambio en el primer mes de la ventana también se marca.
 */
export const huboCambioDeRegimen = (
  historial: readonly RegimenDelHistorial[],
  mes: string,
  mesDeInicio: string,
): boolean =>
  mes > mesDeInicio && historial.some((r) => r.fechaDesde.slice(0, 7) === mes);

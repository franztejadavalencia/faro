import { CodigoRegimen } from '../constants/plataforma.constants';
import {
  esFechaValida,
  MesCalendario,
  mesDe,
  mesLegible,
  primerDiaDelMes,
} from './fechas-periodo';

export interface ReglasCambioRegimen {
  /** `Reloj.hoy()`. */
  hoy: string;
  /** Último mes `CERRADO` del negocio, o `null`. */
  ultimoCerrado: MesCalendario | null;
  /** Mayor `fecha_desde` del historial del negocio (nunca vacío: el registro crea la primera). */
  ultimaFechaDesde: string;
  /** Régimen que rige desde `ultimaFechaDesde`. */
  regimenActual: CodigoRegimen;
  regimenNuevo: CodigoRegimen;
}

const indiceMes = ({ anio, mes }: MesCalendario) => anio * 12 + mes;

/**
 * Mensaje de error de un cambio de régimen, o `null` si vale (spec §5.1, decisiones 15 y 39). En
 * orden: formato, día 1, no posterior al mes actual, mes posterior al último cerrado, posterior
 * al último cambio (no pisa el historial) y régimen distinto del que ya rige.
 */
export function errorDeCambioRegimen(
  fechaDesde: unknown,
  r: ReglasCambioRegimen,
): string | null {
  if (!esFechaValida(fechaDesde)) {
    return 'La fecha debe tener el formato AAAA-MM-DD y ser un día válido.';
  }
  if (fechaDesde.slice(8) !== '01') {
    return 'El cambio de régimen rige desde el día 1 de un mes.';
  }
  if (fechaDesde > primerDiaDelMes(r.hoy)) {
    return 'El cambio de régimen no puede regir desde un mes posterior al actual.';
  }
  if (
    r.ultimoCerrado !== null &&
    indiceMes(mesDe(fechaDesde)) <= indiceMes(r.ultimoCerrado)
  ) {
    return (
      `El mes ${mesLegible(mesDe(fechaDesde))} está cerrado (el último mes cerrado es ` +
      `${mesLegible(r.ultimoCerrado)}). Elija un mes abierto.`
    );
  }
  if (fechaDesde <= r.ultimaFechaDesde) {
    return (
      `Ya hay un cambio de régimen desde ${mesLegible(mesDe(r.ultimaFechaDesde))}: ` +
      'el nuevo debe regir desde un mes posterior.'
    );
  }
  if (r.regimenNuevo === r.regimenActual) {
    return 'El negocio ya está en ese régimen.';
  }
  return null;
}

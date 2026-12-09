import { hoyEnNegocio } from './fecha-negocio.util';

export interface RangoDeFechas {
  desde: string;
  hasta: string;
}

/** Hoy, en el día de La Paz. */
export function rangoDeHoy(ahora: Date = new Date()): RangoDeFechas {
  const hoy = hoyEnNegocio(ahora);
  return { desde: hoy, hasta: hoy };
}

/** Del día 1 del mes en curso hasta hoy, en el día de La Paz. */
export function rangoDelMes(ahora: Date = new Date()): RangoDeFechas {
  const hoy = hoyEnNegocio(ahora);
  return { desde: `${hoy.slice(0, 8)}01`, hasta: hoy };
}

/** Del 1 de enero del año en curso hasta hoy, en el día de La Paz (la gestión contable, decisión 214). */
export function rangoDelAnio(ahora: Date = new Date()): RangoDeFechas {
  const hoy = hoyEnNegocio(ahora);
  return { desde: `${hoy.slice(0, 5)}01-01`, hasta: hoy };
}

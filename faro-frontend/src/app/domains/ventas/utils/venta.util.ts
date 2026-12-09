import { hoyEnNegocio } from '@shared/utils/fecha-negocio.util';
import { TipoVenta } from '../models/venta.model';

/** Líneas por venta (`MAX_LINEAS_VENTA` del backend). */
export const MAX_LINEAS_VENTA = 200;

export const TIPOS_VENTA: readonly { codigo: TipoVenta; nombre: string }[] = [
  { codigo: 'POS', nombre: 'Punto de venta' },
  { codigo: 'RESUMEN', nombre: 'Resumida' },
];

export function nombreDeTipoVenta(tipo: TipoVenta): string {
  return TIPOS_VENTA.find((t) => t.codigo === tipo)?.nombre ?? tipo;
}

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

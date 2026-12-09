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

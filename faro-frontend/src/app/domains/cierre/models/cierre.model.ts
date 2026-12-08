/** Espejo parcial de `MesDelCierreDto` (D13): lo que V1b necesita para saber el último mes cerrado. */
export type EstadoMes = 'ABIERTO' | 'CERRADO' | 'SIN_MOVIMIENTOS';

export interface MesDelCierre {
  /** `AAAA-MM`. */
  mes: string;
  estado: EstadoMes;
  fechaCierre: string | null;
  cerrable: boolean;
  reabrible: boolean;
}

import { CriterioProrrateo } from '../../negocio/models/negocio.model';

/** Espejo de `cierre/dto/cierre.dto.ts` (D13). Los montos son texto con su escala. */

/** `SIN_MOVIMIENTOS`: el mes no tiene periodo (nadie registró nada); se cierra igual (decisión 140). */
export type EstadoMes = 'ABIERTO' | 'CERRADO' | 'SIN_MOVIMIENTOS';

export interface UsuarioDelCierre {
  idUsuario: number;
  nombre: string;
}

export interface MesDelCierre {
  /** `AAAA-MM`. */
  mes: string;
  estado: EstadoMes;
  fechaCierre: string | null;
  usuarioCierre: UsuarioDelCierre | null;
  fechaReapertura: string | null;
  usuarioReapertura: UsuarioDelCierre | null;
  motivoReapertura: string | null;
  /** Es el siguiente a cerrar y ya terminó (decisión 216). */
  cerrable: boolean;
  /** Es el último cerrado. */
  reabrible: boolean;
}

export interface ResumenDelCierre {
  criterio: CriterioProrrateo;
  gastoTotal: string;
  gastoSinAsignar: string;
  cantidadProductos: number;
  ventaNeta: string;
  margenContribucion: string;
  utilidadNeta: string;
}

export interface Cierre {
  periodo: MesDelCierre;
  /** Solo al cerrar. */
  resumen: ResumenDelCierre | null;
}

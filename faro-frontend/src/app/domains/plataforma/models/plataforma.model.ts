/** Contratos de `/api/plataforma` (D16): espejo de `plataforma/admin/dto/admin.dto.ts`. Solo datos de cuenta. */
export type EstadoNegocio = 'ACTIVO' | 'SUSPENDIDO';

export interface DuenoNegocio {
  idUsuario: number;
  usuario: string;
  nombre: string;
  activo: boolean;
  bloqueado: boolean;
  dosFactores: boolean;
}

export interface NegocioAdmin {
  idNegocio: number;
  nombre: string;
  nit: string | null;
  estado: EstadoNegocio;
  /** Instante ISO. */
  fechaRegistro: string;
  /** `AAAA-MM-DD`. */
  fechaInicio: string;
  metodoValuacion: 'PPP' | 'PEPS';
  regimen: { codigo: string; nombre: string; desde: string } | null;
  usuariosActivos: number;
  dueno: DuenoNegocio | null;
}

export interface FiltroNegocios {
  estado?: EstadoNegocio | null;
  /** Parte del nombre o del NIT. */
  q?: string | null;
  pagina?: number;
  tamano?: number;
}

export interface RegistroBitacoraPlataforma {
  id: number;
  /** Instante ISO. */
  fecha: string;
  evento: string;
  usuario: { id: number; nombre: string } | null;
  idNegocio: number | null;
  /** Nombre del negocio afectado. */
  negocio: string | null;
  ip: string | null;
  detalle: Record<string, unknown> | null;
  url: string | null;
  metodo: string | null;
}

/** `desde` y `hasta` son `AAAA-MM-DD`, inclusivos. */
export interface FiltroBitacoraPlataforma {
  evento?: string | null;
  idNegocio?: number | null;
  desde?: string | null;
  hasta?: string | null;
  pagina?: number;
  tamano?: number;
}

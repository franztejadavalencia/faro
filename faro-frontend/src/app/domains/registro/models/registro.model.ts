import { CodigoRegimen } from '../../negocio/models/regimen.model';

export type MetodoValuacion = 'PPP' | 'PEPS';

/** Cuerpo de `POST /api/registro` (espejo de `registro.dto.ts`, decisiones 158 a 160). */
export interface NegocioRegistro {
  nombre: string;
  nit?: string;
  metodoValuacion: MetodoValuacion;
  regimen: CodigoRegimen;
  /** `AAAA-MM-01`: el día 1 de un mes entre 12 meses atrás y el actual (decisión 59). */
  fechaInicio: string;
}

export interface DuenoRegistro {
  nombre: string;
  paterno?: string;
  materno?: string;
  /** Será su usuario; el backend lo normaliza (sin espacios, minúsculas). */
  correo: string;
  clave: string;
}

export interface SolicitudRegistro {
  negocio: NegocioRegistro;
  dueno: DuenoRegistro;
}

/** 201 **sin sesión** (decisión 159): el dueño entra por `POST /api/auth/login`. */
export interface RespuestaRegistro {
  idNegocio: number;
  usuario: string;
}

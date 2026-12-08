import {
  PersonaNueva,
  TipoDocumento,
  TipoPersona,
} from '@shared/models/persona.model';

/** Espejo de `catalogo/dto/proveedor.dto.ts` (D4, decisiones 43 y 184). */
export interface Proveedor {
  idProveedor: number;
  idPersona: number;
  /** Nombre completo o razón social (no trae los apellidos por separado). */
  nombre: string;
  tipo: TipoPersona;
  tipoDocumento: TipoDocumento | null;
  documento: string | null;
  correo: string | null;
  telefono: string | null;
  notas: string | null;
  activo: boolean;
}

/** `GET /proveedores/personas?q=` (hasta 20). */
export interface PersonaParaProveedor {
  idPersona: number;
  nombre: string;
  tipo: TipoPersona;
  tipoDocumento: TipoDocumento | null;
  documento: string | null;
  correo: string | null;
  telefono: string | null;
  /** Ya es un proveedor activo: no puede darse de alta otra vez. */
  esProveedor: boolean;
}

/** `idPersona` (una persona existente) **o** `persona` (una nueva): uno solo. */
export interface CrearProveedor {
  idPersona?: number;
  persona?: PersonaNueva;
  notas?: string;
}

/** Nombre y contacto de la persona; el documento no cambia. */
export interface ContactoProveedor {
  nombre?: string;
  correo?: string;
  telefono?: string;
}

export interface ActualizarProveedor {
  notas?: string;
  persona?: ContactoProveedor;
}

export interface FiltroProveedores {
  /** Documento o nombre de la persona. */
  q?: string;
  incluirInactivos?: boolean;
  pagina?: number;
  tamano?: number;
}

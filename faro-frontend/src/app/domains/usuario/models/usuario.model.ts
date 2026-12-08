/** Contratos de `/api/usuarios` y `/api/personas` (B7): espejo de `usuario.dto.ts` y `persona.dto.ts`. */
export type EstadoUsuario = 'ACTIVOS' | 'INACTIVOS' | 'TODOS';
export type TipoDocumento = 'CI' | 'NIT' | 'OTRO';

export interface RolDeUsuario {
  idRolUsuario: number;
  nombre: string;
  esFijo: boolean;
}

export interface PersonaDeUsuario {
  idPersona: number;
  nombre: string;
  paterno: string | null;
  materno: string | null;
  tipoDocumento: TipoDocumento | null;
  documento: string | null;
  correo: string | null;
  telefono: string | null;
}

/** Nunca lleva la clave ni el secreto TOTP: la API no los devuelve. */
export interface Usuario {
  idUsuario: number;
  usuario: string;
  nombre: string;
  activo: boolean;
  bloqueado: boolean;
  debeCambiarClave: boolean;
  totpActivo: boolean;
  rol: RolDeUsuario;
  persona: PersonaDeUsuario;
}

/** Lo que se envía al dar de alta una persona en el mismo formulario (`PersonaNuevaDto`). */
export interface PersonaNueva {
  nombre: string;
  paterno?: string;
  materno?: string;
  tipoDocumento?: TipoDocumento;
  documento?: string;
  correo?: string;
  telefono?: string;
}

/** `POST /api/usuarios`: una persona existente **o** una nueva, nunca las dos. */
export interface CrearUsuario {
  idPersona?: number;
  persona?: PersonaNueva;
  usuario: string;
  claveTemporal: string;
  idRolUsuario: number;
}

/** `PATCH /api/usuarios/:id`: el documento de la persona no cambia. */
export interface ActualizarUsuario {
  idRolUsuario?: number;
  persona?: Pick<
    PersonaNueva,
    'nombre' | 'paterno' | 'materno' | 'correo' | 'telefono'
  >;
}

/** `GET /api/personas?q=` (hasta 20). */
export interface PersonaBuscada {
  idPersona: number;
  nombre: string;
  tipoDocumento: TipoDocumento | null;
  documento: string | null;
  correo: string | null;
  telefono: string | null;
  tieneUsuario: boolean;
}

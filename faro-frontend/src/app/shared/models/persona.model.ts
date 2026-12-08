/** Tipos de persona compartidos por usuarios y proveedores (espejo de `persona.entity.ts` y `PersonaNuevaDto`). */
export type TipoDocumento = 'CI' | 'NIT' | 'OTRO';
export type TipoPersona = 'NATURAL' | 'JURIDICA';

/** Lo que se envía al dar de alta una persona en el mismo formulario (`PersonaNuevaDto`). */
export interface PersonaNueva {
  /** Sin valor es natural. Una jurídica lleva la razón social en `nombre` y no admite apellidos. */
  tipo?: TipoPersona;
  nombre: string;
  paterno?: string;
  materno?: string;
  tipoDocumento?: TipoDocumento;
  documento?: string;
  correo?: string;
  telefono?: string;
}

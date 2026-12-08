import {
  PersonaNueva,
  TipoDocumento,
  TipoPersona,
} from '../models/persona.model';

/** Valores crudos del subformulario de persona nueva (todo texto; vacío = no se envía). */
export interface PersonaNuevaForm {
  nombre: string;
  paterno: string;
  materno: string;
  tipoDocumento: TipoDocumento | '';
  documento: string;
  correo: string;
  telefono: string;
  /** Solo si el formulario lo pide (proveedores); sin él la persona es natural y no se envía. */
  tipo?: TipoPersona;
}

/**
 * Arma el cuerpo de `PersonaNuevaDto`: recorta, omite lo vacío y mantiene la regla del backend de que
 * `tipoDocumento` y `documento` van **juntos o ninguno** (la valida `documentoCompleto`).
 */
export function armarPersonaNueva(valores: PersonaNuevaForm): PersonaNueva {
  const persona: PersonaNueva = { nombre: valores.nombre.trim() };
  const paterno = valores.paterno.trim();
  const materno = valores.materno.trim();
  const documento = valores.documento.trim();
  const correo = valores.correo.trim();
  const telefono = valores.telefono.trim();
  // Una persona jurídica no lleva apellidos (el backend responde 400): se omiten aunque hayan quedado escritos.
  if (valores.tipo) persona.tipo = valores.tipo;
  if (valores.tipo !== 'JURIDICA') {
    if (paterno) persona.paterno = paterno;
    if (materno) persona.materno = materno;
  }
  if (valores.tipoDocumento && documento) {
    persona.tipoDocumento = valores.tipoDocumento;
    persona.documento = documento;
  }
  if (correo) persona.correo = correo;
  if (telefono) persona.telefono = telefono;
  return persona;
}

/** `true` si el tipo y el número de documento están los dos o ninguno. */
export function documentoCompleto(
  tipoDocumento: string,
  documento: string,
): boolean {
  return !!tipoDocumento === !!documento.trim();
}

export const CLAVE_MIN_CARACTERES = 8;
export const CLAVE_MAX_BYTES = 72;

/** Los bytes de la clave en UTF-8: bcrypt corta en 72 bytes y un carácter con tilde o ñ cuenta por más de uno. */
export function bytesDeClave(clave: string): number {
  return new TextEncoder().encode(clave).length;
}

/**
 * La misma regla que `errorDeClave` del backend (decisión 48): mínimo 8 caracteres y máximo 72 **bytes**.
 * Devuelve el mensaje de error o `null` si la clave sirve. El backend sigue siendo quien decide.
 */
export function errorDeClave(clave: string): string | null {
  if (clave.length < CLAVE_MIN_CARACTERES) {
    return `La clave debe tener al menos ${CLAVE_MIN_CARACTERES} caracteres.`;
  }
  if (bytesDeClave(clave) > CLAVE_MAX_BYTES) {
    return `La clave no puede pasar de ${CLAVE_MAX_BYTES} bytes (los caracteres con tilde o ñ cuentan por más de uno).`;
  }
  return null;
}

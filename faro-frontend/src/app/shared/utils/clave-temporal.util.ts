/**
 * Alfabeto de la clave temporal: sin los caracteres que se confunden al dictarla (`0/O`, `1/l/I`) ni
 * símbolos (F6, A1).
 */
export const ALFABETO_CLAVE =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export const LARGO_CLAVE_TEMPORAL = 12;

/**
 * Clave al azar con `crypto.getRandomValues` y **rejection sampling**: se descartan los bytes que
 * caerían en la cola de `256 % alfabeto` y así cada carácter es equiprobable (un `% alfabeto.length`
 * directo sesgaría los primeros). Cumple la regla de `errorDeClave` (8 a 72 bytes, todo ASCII).
 * Nunca se registra ni se guarda; quien la pide la descarta al cerrar el diálogo.
 */
export function generarClaveTemporal(
  largo = LARGO_CLAVE_TEMPORAL,
  alfabeto = ALFABETO_CLAVE,
  azar: (bytes: Uint8Array) => Uint8Array = (b) => crypto.getRandomValues(b),
): string {
  const limite = 256 - (256 % alfabeto.length);
  let clave = '';
  while (clave.length < largo) {
    for (const byte of azar(new Uint8Array(largo * 2))) {
      if (byte >= limite) continue;
      clave += alfabeto[byte % alfabeto.length];
      if (clave.length === largo) break;
    }
  }
  return clave;
}

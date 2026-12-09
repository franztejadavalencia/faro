/**
 * Una `claveEnvio` nueva: un UUID v4 armado con `crypto.getRandomValues`. `crypto.randomUUID()` solo existe en
 * contextos seguros (HTTPS o localhost) y rompería el formulario si la demo se abre desde el teléfono por la IP de
 * la red local; `getRandomValues` está disponible siempre. El backend la valida con `IsUUID('all')`.
 */
export function nuevaClaveEnvio(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  // Versión 4 y variante RFC 4122.
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(
    '',
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

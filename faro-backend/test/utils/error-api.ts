/** UUID v4 del Nº de solicitud (decisión 114). */
export const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/**
 * Cuerpo de error esperado (decisión 114): lo propio del caso más `idSolicitud`,
 * `metodo` y `ruta`. Se usa con `toEqual`, así un campo de más o de menos sigue
 * fallando.
 */
export function errorApi(
  base: Record<string, unknown>,
  pedido: { metodo?: string; ruta?: string } = {},
): Record<string, unknown> {
  return {
    ...base,
    idSolicitud: expect.stringMatching(UUID_V4),
    metodo: pedido.metodo ?? expect.any(String),
    ruta: pedido.ruta ?? expect.any(String),
  };
}

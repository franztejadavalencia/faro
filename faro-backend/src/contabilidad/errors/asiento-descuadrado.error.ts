/**
 * Un asiento construido que no cumple las reglas (menos de 2 líneas, los dos lados en una línea,
 * un monto no positivo o con más de 2 decimales, o Σ debe ≠ Σ haber). Es un bug del constructor o
 * del documento, no un error del usuario: el filtro global responde 500 y deja el detalle en el
 * log (`architecture.md` §10). La base lo repite al `COMMIT` (decisión 171).
 */
export class AsientoDescuadradoError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'AsientoDescuadradoError';
  }
}

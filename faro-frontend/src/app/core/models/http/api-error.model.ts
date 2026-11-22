/**
 * Cuerpo de todo error de la API (B9, decisión 114; `architecture.md` §10). `message` es un
 * arreglo cuando lo arma el `ValidationPipe`.
 */
export interface ApiError {
  statusCode: number;
  message: string | string[];
  error: string;
  /** Nº de solicitud; el mismo que la cabecera `X-Request-Id`. */
  idSolicitud: string;
  metodo: string;
  /** Ruta de la API sin el texto de consulta. */
  ruta: string;
}

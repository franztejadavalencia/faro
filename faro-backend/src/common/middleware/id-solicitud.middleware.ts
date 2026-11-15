import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';

export const CABECERA_ID_SOLICITUD = 'X-Request-Id';

/** Request con el Nº de solicitud que le asignó `idSolicitudMiddleware`. */
export type RequestConId = Request & { idSolicitud?: string };

/**
 * Nº de solicitud (decisión 114, SPEC-44 D5 de SIAP-Dev): un UUID por pedido,
 * asignado al entrar, antes del ruteo y de los guards, así también lo tiene el
 * 404 de una ruta que no existe. Va en la cabecera `X-Request-Id` de toda
 * respuesta y en el cuerpo de todo error. **Nunca** se toma del cliente: soporte
 * lo cita y tiene que ser fiable. Se registra con `app.use()` en
 * `configurarApp`.
 */
export function idSolicitudMiddleware(
  request: RequestConId,
  response: Response,
  next: NextFunction,
): void {
  const id = randomUUID();
  request.idSolicitud = id;
  response.setHeader(CABECERA_ID_SOLICITUD, id);
  next();
}

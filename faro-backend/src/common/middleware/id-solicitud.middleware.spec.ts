import { Response } from 'express';
import {
  CABECERA_ID_SOLICITUD,
  idSolicitudMiddleware,
  RequestConId,
} from './id-solicitud.middleware';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function ejecutar(cabeceras: Record<string, string> = {}) {
  const request = { headers: cabeceras } as unknown as RequestConId;
  const setHeader = jest.fn();
  const next = jest.fn();
  idSolicitudMiddleware(request, { setHeader } as unknown as Response, next);
  return { request, setHeader, next };
}

describe('idSolicitudMiddleware', () => {
  it('asigna un UUID v4 al request y a la cabecera, y sigue', () => {
    const { request, setHeader, next } = ejecutar();
    expect(request.idSolicitud).toMatch(UUID);
    expect(setHeader).toHaveBeenCalledWith(
      CABECERA_ID_SOLICITUD,
      request.idSolicitud,
    );
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('ignora un X-Request-Id enviado por el cliente', () => {
    const { request } = ejecutar({ 'x-request-id': 'falso' });
    expect(request.idSolicitud).not.toBe('falso');
    expect(request.idSolicitud).toMatch(UUID);
  });

  it('cada pedido recibe un Nº distinto', () => {
    expect(ejecutar().request.idSolicitud).not.toBe(
      ejecutar().request.idSolicitud,
    );
  });
});

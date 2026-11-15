import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import {
  ActividadService,
  rutaSinConsulta,
} from '../actividad/actividad.service';
import { RequestConUsuario } from '../types/payload-token';
import {
  describirViolacion,
  getErrorMessage,
  getPgErrorCode,
} from '../utils/error-message';

const UNICO = '23505';
const FORANEA = '23503';
const CHECK = '23514';

/** Lo que ve el usuario en un 500; el detalle va al log con el Nº (decisión 114). */
export const MENSAJE_ERROR_INTERNO =
  'Error interno del servidor. Informe el Nº de solicitud al administrador.';

interface Base {
  statusCode: number;
  message: unknown;
  error?: string;
  [clave: string]: unknown;
}

/**
 * Filtro global (decisiones 32 y 114, `architecture.md` §10). Reemplaza el
 * «todo es 400» de `handleServiceError` de SIAP y arma un **cuerpo único**:
 * `{ statusCode, message, error, idSolicitud, metodo, ruta }`.
 *
 * | Origen                          | Respuesta |
 * |---------------------------------|-----------|
 * | `HttpException`                 | su respuesta (texto u objeto) |
 * | Postgres 23505 (único)          | 409       |
 * | Postgres 23503 (FK)             | 409       |
 * | Postgres 23514 (CHECK)          | 400       |
 * | el resto (incluido un asiento descuadrado) | 500, `MENSAJE_ERROR_INTERNO` |
 *
 * La respuesta nunca trae la restricción, la tabla ni el detalle de Postgres:
 * van al log, con el Nº. Es **el único que registra los errores** en la bitácora
 * de actividad (todo estado ≥ 400, también los 401 y 403 de los guards y el 404
 * de una ruta que no existe); escribirla nunca cambia la respuesta.
 */
@Catch()
export class ExcepcionesFilter implements ExceptionFilter {
  private readonly logger = new Logger(ExcepcionesFilter.name);

  constructor(private readonly actividad: ActividadService) {}

  catch(excepcion: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<RequestConUsuario>();
    const response = http.getResponse<Response>();
    const idSolicitud = request.idSolicitud ?? '';
    const ruta = rutaSinConsulta(request.originalUrl ?? request.url ?? '');

    const base = this.traducir(
      excepcion,
      `[${idSolicitud}] ${request.method} ${ruta}`,
    );

    if (idSolicitud) {
      // `registrar` no lanza (no espera el insert), pero la respuesta del error
      // nunca debe depender de la bitácora.
      try {
        this.actividad.registrar({
          idNegocio: request.usuarioActual?.idNegocio,
          idUsuario: request.usuarioActual?.idUsuario,
          metodo: request.method,
          ruta,
          modulo: request.permisoVerificado?.modulo,
          opcion: request.permisoVerificado?.opcion,
          estadoHttp: base.statusCode,
          ip: request.ip,
          idSolicitud,
        });
      } catch (error: unknown) {
        this.logger.error(
          `[${idSolicitud}] No se pudo registrar el error en la bitácora de actividad: ${getErrorMessage(error)}`,
        );
      }
    }

    if (response.headersSent) return;
    response.status(base.statusCode).json({
      ...base,
      idSolicitud,
      metodo: request.method,
      ruta,
    });
  }

  private traducir(excepcion: unknown, pedido: string): Base {
    if (excepcion instanceof HttpException) {
      const estado = excepcion.getStatus();
      const respuesta = excepcion.getResponse();
      if (estado >= 500) {
        this.logger.error(`${pedido}: ${excepcion.message}`, excepcion.stack);
      }
      return typeof respuesta === 'string'
        ? { statusCode: estado, message: respuesta }
        : {
            ...(respuesta as Record<string, unknown>),
            statusCode: estado,
            message:
              (respuesta as { message?: unknown }).message ?? excepcion.message,
          };
    }

    const codigo = getPgErrorCode(excepcion);

    if (codigo === UNICO || codigo === FORANEA) {
      this.logger.warn(
        `${pedido}: Postgres ${codigo}: ${getErrorMessage(excepcion)} (${describirViolacion(excepcion)})`,
      );
      return {
        statusCode: HttpStatus.CONFLICT,
        message:
          codigo === UNICO
            ? 'Ya existe un registro con esos datos.'
            : 'El registro está relacionado con otros datos o referencia uno que no existe.',
        error: 'Conflict',
      };
    }

    if (codigo === CHECK) {
      this.logger.warn(
        `${pedido}: Postgres ${codigo}: ${getErrorMessage(excepcion)} (${describirViolacion(excepcion)})`,
      );
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Los datos no cumplen una regla de validación.',
        error: 'Bad Request',
      };
    }

    this.logger.error(
      `${pedido}: ${getErrorMessage(excepcion)}`,
      excepcion instanceof Error ? excepcion.stack : undefined,
    );
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: MENSAJE_ERROR_INTERNO,
      error: 'Internal Server Error',
    };
  }
}

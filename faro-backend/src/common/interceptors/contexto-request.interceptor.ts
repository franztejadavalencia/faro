import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Response } from 'express';
import { Observable } from 'rxjs';
import { ActividadService } from '../actividad/actividad.service';
import { RequestContextService } from '../services/request-context.service';
import { RequestConUsuario } from '../types/payload-token';

const LECTURAS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Abre el contexto del request (usuario, negocio, IP, Nº de solicitud) y
 * registra en la bitácora de actividad **las escrituras exitosas** (decisión
 * 115). Se escucha el `finish` de la respuesta y no el fin del observable: Nest
 * fija el estado (201, `@HttpCode`) después de que el observable termina. Los
 * errores los registra solo el filtro global; los 401 y 403 de los guards ni
 * siquiera llegan aquí.
 */
@Injectable()
export class ContextoRequestInterceptor implements NestInterceptor {
  constructor(
    private readonly requestContext: RequestContextService,
    private readonly actividad: ActividadService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<RequestConUsuario>();
    const response = context.switchToHttp().getResponse<Response>();

    if (!LECTURAS.has(request.method) && request.idSolicitud) {
      response.once('finish', () =>
        this.registrarSiSalioBien(request, response),
      );
    }

    return this.requestContext.ejecutarConContexto(
      {
        idUsuario: request.usuarioActual?.idUsuario,
        idNegocio: request.usuarioActual?.idNegocio,
        ip: request.ip,
        userAgent: request.get('user-agent'),
        url: request.originalUrl,
        metodo: request.method,
        idSolicitud: request.idSolicitud,
      },
      () => next.handle(),
    );
  }

  private registrarSiSalioBien(
    request: RequestConUsuario,
    response: Response,
  ): void {
    if (response.statusCode >= 400 || !request.idSolicitud) return;
    this.actividad.registrar({
      idNegocio: request.usuarioActual?.idNegocio,
      idUsuario: request.usuarioActual?.idUsuario,
      metodo: request.method,
      ruta: request.originalUrl,
      modulo: request.permisoVerificado?.modulo,
      opcion: request.permisoVerificado?.opcion,
      estadoHttp: response.statusCode,
      ip: request.ip,
      idSolicitud: request.idSolicitud,
    });
  }
}

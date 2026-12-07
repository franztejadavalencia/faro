import {
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { RequestSesion } from '@seguridad/auth/types/request-sesion';
import { ActorGestion } from '@seguridad/usuario/types/actor-gestion';

/**
 * Quien hace la petición en una ruta de plataforma, de la sesión (nunca del body ni de la ruta).
 * Falla cerrado si la sesión es de un negocio: estas rutas son solo del admin.
 */
export const ActorPlataforma = createParamDecorator(
  (_dato: unknown, context: ExecutionContext): ActorGestion => {
    const request = context.switchToHttp().getRequest<RequestSesion>();
    const idUsuario = request.usuarioActual?.idUsuario;
    if (idUsuario === undefined || request.usuarioActual?.idNegocio !== null) {
      throw new ForbiddenException('La ruta es solo de la plataforma.');
    }
    return { tipo: 'PLATAFORMA', idUsuario };
  },
);

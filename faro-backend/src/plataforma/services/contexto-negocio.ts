import { ForbiddenException } from '@nestjs/common';
import { RequestContextService } from '@common/services/request-context.service';

/**
 * `idNegocio` de la sesión o 403 (falla cerrado, como `NegocioRepository`):
 * el admin de plataforma y las rutas públicas no tienen negocio.
 */
export function idNegocioDelContexto(contexto: RequestContextService): number {
  const idNegocio = contexto.obtenerIdNegocio();
  if (idNegocio === undefined || idNegocio === null) {
    throw new ForbiddenException('Esta operación requiere un negocio.');
  }
  return idNegocio;
}

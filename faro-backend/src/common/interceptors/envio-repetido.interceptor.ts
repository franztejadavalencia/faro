import {
  CallHandler,
  ExecutionContext,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Response } from 'express';
import { Observable, tap } from 'rxjs';
import { esRepetido } from '../utils/envio-repetido.util';

/**
 * Responde 200 (no 201) cuando el servicio devolvió un registro ya guardado con la misma clave de
 * envío (`comoRepetido`, decisión 119; el de SIAP-Dev). Va con `@UseInterceptors` en el método de
 * los `POST` que aceptan `claveEnvio`: así ve la respuesta antes que un interceptor de clase que
 * la copie (`OmitirSinVerCostos`).
 */
@Injectable()
export class EnvioRepetidoInterceptor implements NestInterceptor {
  intercept(
    contexto: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    return next.handle().pipe(
      tap((respuesta) => {
        if (esRepetido(respuesta)) {
          contexto.switchToHttp().getResponse<Response>().status(HttpStatus.OK);
        }
      }),
    );
  }
}

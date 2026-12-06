import { BadRequestException } from '@nestjs/common';
import { esViolacionDe } from './envio-repetido.util';

/**
 * Registro con clave de envío (decisiones 119, 208, 209 y 212): lo común de venta, compra y gasto.
 *
 * 1. **Antes de validar nada**, `buscar(clave)`: el id del documento guardado con esa clave si es
 *    un reenvío, `null` si no hay ninguno, o 400 si la clave es de otro documento (ver
 *    `exigirReenvio`);
 * 2. si no existe, `registrar()` (su propia transacción);
 * 3. si el registro falla y la clave ya está guardada, otro envío con la misma clave terminó primero
 *    (lo frena el índice único `restriccion`, o una regla que ese envío ya consumió, como el stock):
 *    su transacción revirtió entera y se devuelve lo guardado, con la misma regla del paso 1.
 *
 * Sin clave, solo registra. `repetido` le dice al servicio que marque la respuesta con
 * `comoRepetido` (el controlador responde 200 con `EnvioRepetidoInterceptor`).
 */
export async function registrarConClave(envio: {
  claveEnvio: string | null | undefined;
  restriccion: string;
  buscar: (claveEnvio: string) => Promise<number | null>;
  registrar: () => Promise<number>;
}): Promise<{ id: number; repetido: boolean }> {
  const { claveEnvio, restriccion, buscar, registrar } = envio;
  if (!claveEnvio) return { id: await registrar(), repetido: false };
  const previo = await buscar(claveEnvio);
  if (previo !== null) return { id: previo, repetido: true };
  try {
    return { id: await registrar(), repetido: false };
  } catch (error) {
    const guardado = await buscar(claveEnvio);
    if (guardado !== null) return { id: guardado, repetido: true };
    if (esViolacionDe(error, restriccion)) {
      throw new Error(
        `La clave de envío chocó con ${restriccion} y no se encontró su documento.`,
      );
    }
    throw error;
  }
}

/**
 * Regla del reenvío (decisión 209): es el mismo envío si lo registró el mismo usuario
 * (`usuario_registro`, no el vendedor elegido) y, cuando la tabla tiene tipos, es del mismo tipo.
 * Si no, 400 con `mensaje`.
 */
export function exigirReenvio(
  guardado: { usuarioRegistro: number | null },
  idUsuario: number | undefined,
  mismoTipo: boolean,
  mensaje: string,
): void {
  if (!mismoTipo || guardado.usuarioRegistro !== (idUsuario ?? null)) {
    throw new BadRequestException(mensaje);
  }
}

import { getPgErrorCode } from './error-message';

/**
 * Envíos con clave (decisión 119; `envio-repetido.util.ts` de SIAP-Dev, SPEC-51 §6). Un servicio
 * que recibe una clave ya guardada devuelve el registro existente marcado con `comoRepetido`, y
 * `EnvioRepetidoInterceptor` responde 200 en vez de 201. La marca es un **símbolo no enumerable**:
 * no viaja en el JSON.
 */
const REPETIDO = Symbol('envioRepetido');

export function comoRepetido<T extends object>(valor: T): T {
  Object.defineProperty(valor, REPETIDO, { value: true, enumerable: false });
  return valor;
}

export function esRepetido(valor: unknown): boolean {
  return (
    typeof valor === 'object' &&
    valor !== null &&
    (valor as Record<symbol, unknown>)[REPETIDO] === true
  );
}

/**
 * `true` si el error es la violación (23505) del índice único `restriccion`: dos envíos
 * simultáneos con la misma clave. Otra restricción única no cuenta.
 */
export function esViolacionDe(error: unknown, restriccion: string): boolean {
  if (getPgErrorCode(error) !== '23505') return false;
  const origen = (
    typeof error === 'object' && error !== null && 'driverError' in error
      ? (error as { driverError?: unknown }).driverError
      : error
  ) as { constraint?: unknown } | null;
  return origen?.constraint === restriccion;
}

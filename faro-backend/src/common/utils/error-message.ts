export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Código SQLSTATE de un error de Postgres (`QueryFailedError.driverError.code`),
 * o `undefined` si el error no viene del driver.
 */
export function getPgErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;

  const candidate =
    'driverError' in error &&
    typeof error.driverError === 'object' &&
    error.driverError !== null
      ? error.driverError
      : error;

  if (!('code' in candidate)) return undefined;

  return typeof candidate.code === 'string' ? candidate.code : undefined;
}

/**
 * Tabla, restricción y detalle de un error de Postgres (los que traiga el
 * `driverError`), **solo para el log** (decisión 114, `describirViolacion` de
 * SIAP-Dev): la respuesta nunca los trae.
 */
export function describirViolacion(error: unknown): string {
  const origen =
    typeof error === 'object' &&
    error !== null &&
    'driverError' in error &&
    typeof error.driverError === 'object' &&
    error.driverError !== null
      ? error.driverError
      : error;
  const campo = (nombre: string): string => {
    if (typeof origen !== 'object' || origen === null || !(nombre in origen)) {
      return '?';
    }
    const valor = (origen as Record<string, unknown>)[nombre];
    return typeof valor === 'string' && valor !== '' ? valor : '?';
  };
  return `tabla=${campo('table')} restricción=${campo('constraint')} detalle=${campo('detail')}`;
}

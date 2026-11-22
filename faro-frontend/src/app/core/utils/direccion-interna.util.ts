/** Parámetro de `/login` con la dirección que se pidió antes de iniciar sesión. */
export const PARAM_VOLVER_A = 'volverA';

/**
 * Dirección a la que volver tras el login: solo del propio sistema. Empieza con `/`, no con `//`
 * (ni `/\`, que los navegadores toman igual) y no es `/login`; cualquier otra cosa se ignora.
 */
export function direccionInterna(
  direccion: string | null | undefined,
): string | null {
  if (!direccion || !direccion.startsWith('/')) return null;
  if (direccion.startsWith('//') || direccion.startsWith('/\\')) return null;
  if (/^\/login(?:[/?#]|$)/.test(direccion)) return null;
  return direccion;
}

/** Extras de navegación hacia `/login` para volver a `direccion` después de iniciar sesión. */
export function extrasLogin(direccion: string | null | undefined): {
  queryParams?: Record<string, string>;
} {
  const volverA = direccionInterna(direccion);
  return volverA && volverA !== '/'
    ? { queryParams: { [PARAM_VOLVER_A]: volverA } }
    : {};
}

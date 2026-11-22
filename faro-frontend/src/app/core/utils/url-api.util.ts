import { environment } from '@environments/environment';

/**
 * Ruta de un pedido dentro de la API (`/auth/login`, sin `?` ni `#`), o `null` si el pedido no
 * va a la API de FARO (decisión 123: el token no sale a otro origen).
 */
export function rutaEnApi(
  url: string,
  apiUrl: string = environment.apiUrl,
): string | null {
  if (
    url !== apiUrl &&
    !url.startsWith(`${apiUrl}/`) &&
    !url.startsWith(`${apiUrl}?`)
  ) {
    return null;
  }
  const resto = url.slice(apiUrl.length).split(/[?#]/, 1)[0];
  return resto === '' ? '/' : resto;
}

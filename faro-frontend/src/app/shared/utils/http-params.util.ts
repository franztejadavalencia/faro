import { HttpParams } from '@angular/common/http';

type ValorParam = string | number | boolean;

/**
 * Arma los `HttpParams` de un filtro sin los valores vacíos: `undefined`, `null`
 * y `''` se omiten (`HttpParams` no acepta `undefined` y el backend trata un
 * texto vacío como un filtro inválido). `false` y `0` sí se envían.
 */
export function toHttpParams(filtro: object | null | undefined): HttpParams {
  let params = new HttpParams();
  for (const [clave, valor] of Object.entries(filtro ?? {})) {
    if (valor === undefined || valor === null || valor === '') continue;
    params = params.set(clave, String(valor as ValorParam));
  }
  return params;
}

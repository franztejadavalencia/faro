import { effect, EffectRef, inject, Resource, untracked } from '@angular/core';
import { AvisoService } from '@services/sistema/aviso.service';

/**
 * Valor de un `resource()` sin lanzar: `value()` lanza `ResourceValueError` si
 * el recurso está en error, así que toda lectura pasa por `hasValue()`. Sin
 * valor (cargando, inactivo o en error) devuelve `undefined`, para seguir
 * usando `?? []` como valor por defecto.
 */
export function valorDe<T>(recurso: Resource<T>): NonNullable<T> | undefined {
  return recurso.hasValue() ? (recurso.value() as NonNullable<T>) : undefined;
}

/**
 * Error original de un recurso: si el loader rechaza con algo que no es un
 * `Error` (p. ej. `HttpErrorResponse`), Angular lo envuelve y lo deja en
 * `cause`.
 */
export function causaDe(error: Error): unknown {
  return error.cause !== undefined ? error.cause : error;
}

/**
 * Muestra como mensaje el error de cada recurso cuando entra en estado de
 * error (un efecto por recurso, para no repetir el aviso de los demás).
 * El 401 lo avisa `sesionExpiradaInterceptor`. Se llama en contexto de
 * inyección (inicializador de campo o constructor).
 */
export function avisarErrores(...recursos: Resource<unknown>[]): EffectRef[] {
  const aviso = inject(AvisoService);
  return recursos.map((recurso) =>
    effect(() => {
      const error = recurso.error();
      if (!error) return;
      const causa = causaDe(error);
      if ((causa as { status?: number })?.status === 401) return;
      untracked(() => aviso.errorApi(causa));
    }),
  );
}

import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';

import { SessionService } from '@services/auth/session.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';

/** Pantalla con un formulario largo o un carrito que puede tener cambios sin guardar. */
export interface ConDatosSinEnviar {
  haySinEnviar(): boolean;
  /** Texto propio de la confirmación; `null` o sin la función = el de siempre. */
  textoSalir?(): string | null;
}

/**
 * Pide confirmación antes de salir de una pantalla con cambios sin guardar (de SIAP-Dev). Solo cubre
 * la navegación dentro de la aplicación: recargar o cerrar la pestaña lo salta. El aviso del navegador
 * (`beforeunload`) llega en D8 con el carrito del POS (respuesta 7 de F3).
 */
export const cambiosSinEnviarGuard: CanDeactivateFn<ConDatosSinEnviar> = (
  componente,
) => {
  // Sin sesión (otra pestaña la cerró o hubo un 401) la salida es forzada: no se pregunta (A3 de F4).
  if (!inject(SessionService).hasToken()) return true;
  if (!componente.haySinEnviar()) return true;
  return inject(ConfirmacionService).confirmar({
    titulo: 'Hay cambios sin guardar',
    mensaje:
      componente.textoSalir?.() ??
      'Si sale ahora se pierden los cambios. ¿Salir de todos modos?',
    textoAceptar: 'Salir',
    textoCancelar: 'Quedarme',
  });
};

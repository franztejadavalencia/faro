import { Provider } from '@angular/core';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';

/**
 * Apaga las animaciones de Material en las pruebas. Reemplaza el `provideNoopAnimations()` de los
 * specs de SIAP-Dev: FARO no instala `@angular/animations` y Material 20 ya no lo necesita (usa
 * animaciones CSS, que se apagan con `MATERIAL_ANIMATIONS`).
 */
export function provideSinAnimaciones(): Provider {
  return {
    provide: MATERIAL_ANIMATIONS,
    useValue: { animationsDisabled: true },
  };
}

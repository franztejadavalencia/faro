import { inject, Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';

import {
  ConfirmarDialogComponent,
  ConfirmarDialogData,
} from '@core/components/confirmar-dialog/confirmar-dialog.component';

/**
 * Confirmaciones del sistema (decisión 117, SPEC-44 D6 de SIAP-Dev): un diálogo de Material común,
 * sin límite de caracteres y con saltos de línea. Una sola confirmación por acción. `peligro` pinta
 * el botón de aceptar con `--faro-perdida` (eliminar, anular).
 *
 * Sin el `aceptadaReciente()` de SIAP-Dev: solo lo usa `RetrocesoDialogos`, que FARO no porta.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmacionService {
  private readonly dialog = inject(MatDialog);

  /** `true` si el usuario acepta; `false` con «Cancelar» o Esc. */
  async confirmar(datos: ConfirmarDialogData): Promise<boolean> {
    const ref = this.dialog.open<
      ConfirmarDialogComponent,
      ConfirmarDialogData,
      boolean
    >(ConfirmarDialogComponent, {
      data: datos,
      disableClose: true,
      width: 'min(460px, 92vw)',
      autoFocus: 'first-tabbable',
    });
    return (await firstValueFrom(ref.afterClosed())) === true;
  }
}

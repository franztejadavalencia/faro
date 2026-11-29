import { inject, Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';

import { SelectorDialogComponent } from './selector-dialog.component';
import { ResultadoSelector, SelectorDialogData } from './selector-dialog.model';

/**
 * Abre el selector de los combobox en el celular y devuelve lo elegido (`undefined` si se cerró sin
 * elegir). De SIAP-Dev **sin** `RetrocesoDialogos` (✗ en `base-desde-siap.md`): «atrás» del navegador
 * hace lo de siempre en `MatDialog`, cierra el diálogo y navega (respuesta 2 de F3).
 */
@Injectable({ providedIn: 'root' })
export class SelectorService {
  private readonly dialog = inject(MatDialog);

  async abrir(
    data: SelectorDialogData,
  ): Promise<ResultadoSelector | undefined> {
    const ref = this.dialog.open<
      SelectorDialogComponent,
      SelectorDialogData,
      ResultadoSelector
    >(SelectorDialogComponent, {
      data,
      autoFocus: false,
      restoreFocus: false,
      width: '100vw',
      maxWidth: '100vw',
    });
    return firstValueFrom(ref.afterClosed());
  }
}

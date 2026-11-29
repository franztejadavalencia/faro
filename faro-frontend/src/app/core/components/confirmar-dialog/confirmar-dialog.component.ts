import { Component, HostListener, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';

import { MsgService } from '@services/sistema/msg.service';

/** Datos de `ConfirmacionService.confirmar` (decisión 117). */
export interface ConfirmarDialogData {
  titulo: string;
  /** Sin límite de largo; los saltos de línea se respetan. */
  mensaje: string;
  textoAceptar: string;
  /** Sin valor: `MsgService.cancelButton` ("Cancelar"). */
  textoCancelar?: string;
  /**
   * Acción destructiva (eliminar, anular): el botón de aceptar va en `--faro-perdida`, el color de
   * alertas de FARO (decisión 23: sin rojo).
   */
  peligro?: boolean;
}

/**
 * Contenido del diálogo de `ConfirmacionService` (de SIAP-Dev, SPEC-44 D6). Aceptar primero y
 * Cancelar después, como los formularios; el foco inicial va en Cancelar para que un Enter apurado
 * no confirme.
 */
@Component({
  selector: 'app-confirmar-dialog',
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title class="confirmar-titulo">{{ datos.titulo }}</h2>
    <mat-dialog-content class="confirmar-mensaje">{{
      datos.mensaje
    }}</mat-dialog-content>
    <mat-dialog-actions>
      <button
        mat-raised-button
        type="button"
        [class.boton-form-aceptar]="!datos.peligro"
        [class.boton-form-peligro]="datos.peligro"
        [mat-dialog-close]="true"
      >
        {{ datos.textoAceptar }}
      </button>
      <button
        mat-raised-button
        type="button"
        class="boton-form-cancelar"
        cdkFocusInitial
        [mat-dialog-close]="false"
      >
        {{ textoCancelar }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .confirmar-mensaje {
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
  `,
})
export class ConfirmarDialogComponent {
  protected readonly datos = inject<ConfirmarDialogData>(MAT_DIALOG_DATA);
  protected readonly textoCancelar =
    this.datos.textoCancelar ?? inject(MsgService).cancelButton;
  private readonly ref = inject(
    MatDialogRef<ConfirmarDialogComponent, boolean>,
  );

  /** Esc cancela (el fondo no cierra: una confirmación se responde). */
  @HostListener('document:keydown.escape')
  protected alEscape(): void {
    this.ref.close(false);
  }
}

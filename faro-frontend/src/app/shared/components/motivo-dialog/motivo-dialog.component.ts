import { Component, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import { MsgService } from '@services/sistema/msg.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';

export interface MotivoDialogData {
  titulo: string;
  /** Texto de advertencia sobre la acción (p. ej. que es irreversible). */
  advertencia?: string;
  /** Texto del botón de aceptar. */
  accion?: string;
  /** Largo máximo del motivo (por defecto 255; la anulación admite 500). */
  maxLength?: number;
}

const MOTIVO_MAX_LENGTH = 255;

/**
 * Pide un motivo obligatorio para un cambio de estado (anular, cancelar,
 * suspender). Devuelve el motivo o undefined si se cierra sin aceptar.
 */
@Component({
  selector: 'app-motivo-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
  ],
  templateUrl: './motivo-dialog.component.html',
  styleUrl: './motivo-dialog.component.scss',
})
export class MotivoDialogComponent {
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly aviso = inject(AvisoService);
  protected readonly data = inject<MotivoDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(
    MatDialogRef<MotivoDialogComponent, string>,
  );
  private readonly msgService = inject(MsgService);

  protected readonly maxLength = this.data.maxLength ?? MOTIVO_MAX_LENGTH;
  protected readonly control = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(this.maxLength)],
  });

  onConfirmAceptar() {
    if (this.control.invalid || !this.control.value.trim()) {
      this.control.markAsTouched();
      this.aviso.error('Indique el motivo');
      return;
    }
    void this.confirmacion
      .confirmar({
        titulo: this.msgService.confirmTitle,
        mensaje: this.msgService.confirm,
        textoAceptar: this.msgService.okButton,
        textoCancelar: this.msgService.cancelButton,
      })
      .then((aceptado) => {
        if (aceptado) {
          this.dialogRef.close(this.control.value.trim());
        }
      });
  }

  onConfirmClose() {
    if (!this.control.value.trim()) {
      this.dialogRef.close();
      return;
    }
    void this.confirmacion
      .confirmar({
        titulo: this.msgService.confirmTitle,
        mensaje: this.msgService.confirmExit,
        textoAceptar: this.msgService.okButton,
        textoCancelar: this.msgService.cancelButton,
      })
      .then((aceptado) => {
        if (aceptado) {
          this.dialogRef.close();
        }
      });
  }
}

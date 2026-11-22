import { Component, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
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
import { ConfirmacionService } from '@services/sistema/confirmacion.service';

export interface NotasDialogData {
  notas: string | null;
  titulo?: string;
}

const NOTAS_MAX_LENGTH = 255;

@Component({
  selector: 'app-notas-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
  ],
  templateUrl: './notas-dialog.component.html',
  styleUrl: './notas-dialog.component.scss',
})
export class NotasDialogComponent {
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly data = inject<NotasDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(
    MatDialogRef<NotasDialogComponent, string | null>,
  );
  private readonly msgService = inject(MsgService);

  readonly maxLength = NOTAS_MAX_LENGTH;
  readonly titulo = this.data.titulo ?? 'Notas';
  readonly control = new FormControl(this.data.notas ?? '', {
    nonNullable: true,
  });

  onConfirmGuardar() {
    void this.confirmacion
      .confirmar({
        titulo: this.msgService.confirmTitle,
        mensaje: this.msgService.confirm,
        textoAceptar: this.msgService.okButton,
        textoCancelar: this.msgService.cancelButton,
      })
      .then((aceptado) => {
        if (aceptado) {
          this.guardar();
        }
      });
  }

  guardar() {
    this.dialogRef.close(this.control.value.trim() || null);
  }

  onConfirmClose() {
    void this.confirmacion
      .confirmar({
        titulo: this.msgService.confirmTitle,
        mensaje: this.msgService.confirmExit,
        textoAceptar: this.msgService.okButton,
        textoCancelar: this.msgService.cancelButton,
      })
      .then((aceptado) => {
        if (aceptado) {
          this.cancelar();
        }
      });
  }

  cancelar() {
    this.dialogRef.close();
  }
}

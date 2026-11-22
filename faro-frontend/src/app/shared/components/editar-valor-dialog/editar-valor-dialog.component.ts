import { Component, inject } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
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

/**
 * Con `tipo: 'number'` el valor entra y sale como **texto** con punto decimal (`"12.50"`), como los
 * montos, costos y cantidades de la API: nunca pasa por `number` (decisión 28, respuesta 12 de F3).
 * Al escribir se acepta la coma (`12,5`) y se devuelve con punto. Sin negativos.
 */
export interface EditarValorDialogData {
  titulo: string;
  label: string;
  valor: string;
  tipo: 'number' | 'text';
  /** Decimales admitidos con `tipo: 'number'`: 2 por defecto (montos); 4 costos, 3 cantidades. */
  decimales?: number;
  /** Con `tipo: 'number'`, el cero no vale (p. ej. una cantidad). */
  mayorACero?: boolean;
  maxLength?: number;
}

/** Número sin signo, con coma o punto decimal y hasta `decimales` decimales; sin aritmética. */
export function numeroTexto(
  decimales: number,
  mayorACero: boolean,
): ValidatorFn {
  const patron =
    decimales > 0 ? new RegExp(`^\\d+([.,]\\d{1,${decimales}})?$`) : /^\d+$/;
  return (control: AbstractControl<string>): ValidationErrors | null => {
    const valor = control.value?.trim() ?? '';
    if (!valor) return null;
    if (!patron.test(valor)) return { numero: { decimales } };
    if (mayorACero && /^[0.,]+$/.test(valor)) return { mayorACero: true };
    return null;
  };
}

@Component({
  selector: 'app-editar-valor-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
  ],
  templateUrl: './editar-valor-dialog.component.html',
  styleUrl: './editar-valor-dialog.component.scss',
})
export class EditarValorDialogComponent {
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly data = inject<EditarValorDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(
    MatDialogRef<EditarValorDialogComponent, string>,
  );
  private readonly msgService = inject(MsgService);

  readonly titulo = this.data.titulo;
  readonly label = this.data.label;
  readonly tipo = this.data.tipo;
  readonly decimales = this.data.decimales ?? 2;
  readonly maxLength = this.data.maxLength ?? null;

  readonly control = new FormControl(this.data.valor, {
    nonNullable: true,
    validators: [
      Validators.required,
      ...(this.tipo === 'number'
        ? [numeroTexto(this.decimales, this.data.mayorACero ?? false)]
        : []),
      ...(this.maxLength != null ? [Validators.maxLength(this.maxLength)] : []),
    ],
  });

  onConfirmGuardar() {
    if (this.control.invalid) {
      this.control.markAsTouched();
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
          this.guardar();
        }
      });
  }

  guardar() {
    const valor = this.control.value.trim();
    this.dialogRef.close(
      this.tipo === 'number' ? valor.replace(',', '.') : valor,
    );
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
          this.close();
        }
      });
  }

  close() {
    this.dialogRef.close();
  }
}

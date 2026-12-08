import { Component, inject, signal } from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Observable, firstValueFrom } from 'rxjs';

import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';

export interface ReautenticarData<T = unknown> {
  titulo: string;
  advertencia?: string;
  textoAceptar: string;
  /** Acción destructiva: el botón va en `--faro-perdida`. */
  peligro?: boolean;
  /** Llama a la API con la clave y el código; si falla, el diálogo sigue abierto. */
  ejecutar: (clave: string, codigo: string) => Observable<T>;
}

/** Lo que devuelve el diálogo al cerrarse con éxito (`undefined` si se cancela). */
export interface ReautenticarResultado<T = unknown> {
  valor: T;
}

/**
 * Pide la **clave y un código** (de la app o de respaldo) para tocar la 2FA (desactivar o regenerar los
 * códigos, decisión 103). Un fallo responde 400 y suma al bloqueo de la cuenta: se avisa con el texto del
 * backend (un 429 también) y se vuelve a pedir el código. Ni la clave ni el código pasan por avisos ni logs
 * y se descartan con el diálogo.
 */
@Component({
  selector: 'app-reautenticar-dialog',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
  ],
  templateUrl: './reautenticar-dialog.component.html',
  styleUrl: './reautenticar-dialog.component.scss',
})
export class ReautenticarDialogComponent {
  private readonly aviso = inject(AvisoService);
  private readonly dialogRef = inject(
    MatDialogRef<ReautenticarDialogComponent, ReautenticarResultado>,
  );
  private readonly msg = inject(MsgService);

  protected readonly data = inject<ReautenticarData>(MAT_DIALOG_DATA);
  protected readonly enviando = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    clave: ['', [Validators.required]],
    codigo: ['', [Validators.required, Validators.maxLength(20)]],
  });

  protected async confirmar(): Promise<void> {
    if (this.enviando()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    const { clave, codigo } = this.form.getRawValue();
    this.enviando.set(true);
    try {
      const valor = await firstValueFrom(
        this.data.ejecutar(clave, codigo.replace(/\s/g, '')),
      );
      this.dialogRef.close({ valor });
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo confirmar');
      this.form.controls.codigo.reset('');
    } finally {
      this.enviando.set(false);
    }
  }
}

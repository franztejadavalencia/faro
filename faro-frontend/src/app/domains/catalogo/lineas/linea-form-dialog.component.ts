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
import { firstValueFrom } from 'rxjs';

import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';
import { Linea } from '../models/linea.model';
import { LineaService } from '../services/linea.service';

export interface LineaFormData {
  /** Con línea, es renombrar; sin ella, el alta. */
  linea?: Linea;
}

/** Alta y cambio de nombre de una línea (V2a): nombre de hasta 100 caracteres. */
@Component({
  selector: 'app-linea-form-dialog',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
  ],
  templateUrl: './linea-form-dialog.component.html',
})
export class LineaFormDialogComponent {
  private readonly aviso = inject(AvisoService);
  private readonly dialogRef = inject(
    MatDialogRef<LineaFormDialogComponent, Linea>,
  );
  private readonly lineas = inject(LineaService);
  private readonly msg = inject(MsgService);

  protected readonly data = inject<LineaFormData>(MAT_DIALOG_DATA);
  protected readonly enviando = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    nombre: [
      this.data.linea?.nombre ?? '',
      [Validators.required, Validators.maxLength(100)],
    ],
  });

  protected async guardar(): Promise<void> {
    if (this.enviando()) return;
    const nombre = this.form.controls.nombre.value.trim();
    if (!nombre || this.form.invalid) {
      this.form.markAllAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    this.enviando.set(true);
    try {
      const linea = this.data.linea
        ? await firstValueFrom(
            this.lineas.renombrar(this.data.linea.idLinea, nombre),
          )
        : await firstValueFrom(this.lineas.crear(nombre));
      this.aviso.exito(this.data.linea ? this.msg.updated : this.msg.added);
      this.dialogRef.close(linea);
    } catch (error) {
      // 409: ya existe una línea con ese nombre.
      this.aviso.errorApi(
        error,
        this.data.linea
          ? 'No se pudo renombrar la línea'
          : 'No se pudo crear la línea',
      );
    } finally {
      this.enviando.set(false);
    }
  }
}

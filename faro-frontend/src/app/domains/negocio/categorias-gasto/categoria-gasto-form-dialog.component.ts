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
import { CategoriaGasto } from '../models/categoria-gasto.model';
import { CategoriaGastoService } from '../services/categoria-gasto.service';

export interface CategoriaGastoFormData {
  /** Con categoría, es renombrar (también renombra su subcuenta); sin ella, el alta. */
  categoria?: CategoriaGasto;
}

/** Alta y cambio de nombre de una categoría de gasto (V1b): nombre de hasta 100 caracteres. */
@Component({
  selector: 'app-categoria-gasto-form-dialog',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
  ],
  templateUrl: './categoria-gasto-form-dialog.component.html',
  styles: `
    .categoria-nota {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class CategoriaGastoFormDialogComponent {
  private readonly aviso = inject(AvisoService);
  private readonly categorias = inject(CategoriaGastoService);
  private readonly dialogRef = inject(
    MatDialogRef<CategoriaGastoFormDialogComponent, CategoriaGasto>,
  );
  private readonly msg = inject(MsgService);

  protected readonly data = inject<CategoriaGastoFormData>(MAT_DIALOG_DATA);
  protected readonly enviando = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    nombre: [
      this.data.categoria?.nombre ?? '',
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
      const categoria = this.data.categoria
        ? await firstValueFrom(
            this.categorias.renombrar(
              this.data.categoria.idCategoriaGasto,
              nombre,
            ),
          )
        : await firstValueFrom(this.categorias.crear(nombre));
      this.aviso.exito(this.data.categoria ? this.msg.updated : this.msg.added);
      this.dialogRef.close(categoria);
    } catch (error) {
      // El 409 (nombre repetido o tope de 99 subcuentas) trae su texto en el aviso.
      this.aviso.errorApi(
        error,
        this.data.categoria
          ? 'No se pudo renombrar la categoría'
          : 'No se pudo crear la categoría',
      );
    } finally {
      this.enviando.set(false);
    }
  }
}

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
import { Rol } from '../models/rol.model';
import { RolService } from '../services/rol.service';

export interface RolFormData {
  /** Con rol, es la edición; sin él, el alta (el rol nace sin permisos). */
  rol?: Rol;
}

/** Alta y edición de un rol propio del negocio (F6b): nombre (100) y descripción (200). */
@Component({
  selector: 'app-rol-form-dialog',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
  ],
  templateUrl: './rol-form-dialog.component.html',
  styles: `
    .rol-nota {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class RolFormDialogComponent {
  private readonly aviso = inject(AvisoService);
  private readonly dialogRef = inject(
    MatDialogRef<RolFormDialogComponent, Rol>,
  );
  private readonly msg = inject(MsgService);
  private readonly roles = inject(RolService);

  protected readonly data = inject<RolFormData>(MAT_DIALOG_DATA);
  protected readonly enviando = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    nombre: [
      this.data.rol?.nombre ?? '',
      [Validators.required, Validators.maxLength(100)],
    ],
    descripcion: [
      this.data.rol?.descripcion ?? '',
      [Validators.maxLength(200)],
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
    const descripcion = this.form.controls.descripcion.value.trim();
    this.enviando.set(true);
    try {
      const rol = this.data.rol
        ? await firstValueFrom(
            this.roles.actualizar(this.data.rol.idRolUsuario, {
              nombre,
              descripcion,
            }),
          )
        : await firstValueFrom(
            this.roles.crear({ nombre, ...(descripcion && { descripcion }) }),
          );
      this.aviso.exito(this.data.rol ? this.msg.updated : this.msg.added);
      this.dialogRef.close(rol);
    } catch (error) {
      this.aviso.errorApi(
        error,
        this.data.rol ? 'No se pudo guardar el rol' : 'No se pudo crear el rol',
      );
    } finally {
      this.enviando.set(false);
    }
  }
}

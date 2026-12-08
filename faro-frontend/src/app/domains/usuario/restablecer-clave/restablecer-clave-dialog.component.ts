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
import { firstValueFrom } from 'rxjs';

import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';
import { ClaveTemporalComponent } from '@shared/components/clave-temporal/clave-temporal.component';
import { Usuario } from '../models/usuario.model';
import { UsuarioService } from '../services/usuario.service';

export interface RestablecerClaveData {
  usuario: Usuario;
}

/**
 * Restablece la clave de un usuario (F6a, decisión 48): el dueño escribe o genera una clave temporal.
 * Cierra las sesiones abiertas del usuario (`version_sesion`) y lo obliga a cambiarla al entrar. La
 * clave no pasa por avisos ni logs y se descarta con el diálogo.
 */
@Component({
  selector: 'app-restablecer-clave-dialog',
  imports: [
    ClaveTemporalComponent,
    MatButtonModule,
    MatDialogModule,
    ReactiveFormsModule,
  ],
  templateUrl: './restablecer-clave-dialog.component.html',
  styleUrl: './restablecer-clave-dialog.component.scss',
})
export class RestablecerClaveDialogComponent {
  private readonly aviso = inject(AvisoService);
  private readonly dialogRef = inject(
    MatDialogRef<RestablecerClaveDialogComponent, boolean>,
  );
  private readonly msg = inject(MsgService);
  private readonly usuarios = inject(UsuarioService);

  protected readonly data = inject<RestablecerClaveData>(MAT_DIALOG_DATA);
  protected readonly enviando = signal(false);
  protected readonly clave = inject(NonNullableFormBuilder).control('', [
    Validators.required,
    Validators.minLength(8),
  ]);

  protected async restablecer(): Promise<void> {
    if (this.enviando()) return;
    if (this.clave.invalid) {
      this.clave.markAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    this.enviando.set(true);
    try {
      await firstValueFrom(
        this.usuarios.restablecerClave(
          this.data.usuario.idUsuario,
          this.clave.value,
        ),
      );
      this.aviso.exito(
        'Clave restablecida. El usuario deberá cambiarla al entrar.',
      );
      this.dialogRef.close(true);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo restablecer la clave');
    } finally {
      this.enviando.set(false);
    }
  }
}

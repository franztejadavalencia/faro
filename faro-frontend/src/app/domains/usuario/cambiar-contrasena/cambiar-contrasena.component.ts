import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormGroupDirective,
  NgForm,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';

import { RUTAS } from '@core/constants/rutas';
import { ConDatosSinEnviar } from '@core/guards/cambios-sin-enviar.guard';
import { AuthService } from '@services/auth/auth.service';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';

/** Largo mínimo de la clave (decisión 48); la política completa la aplica el backend. */
export const CLAVE_MIN_CARACTERES = 8;

function clavesCoinciden(grupo: AbstractControl): ValidationErrors | null {
  return grupo.get('claveNueva')?.value === grupo.get('confirmacion')?.value
    ? null
    : { clavesNoCoinciden: true };
}

/**
 * `clavesNoCoinciden` está en el grupo, no en el control, y `mat-error` solo se dibuja si el control
 * está en error: la confirmación también lo está cuando el grupo dice que no coinciden.
 */
export class ConfirmacionMatcher implements ErrorStateMatcher {
  isErrorState(
    control: AbstractControl | null,
    form: FormGroupDirective | NgForm | null,
  ): boolean {
    const enError =
      !!control &&
      (control.invalid || !!form?.form.hasError('clavesNoCoinciden'));
    return enError && (!!control?.touched || !!form?.submitted);
  }
}

export const AVISO_CLAVES_NO_COINCIDEN = 'Las contraseñas no coinciden.';

/**
 * Cambio de contraseña, como página (no diálogo). Con `debeCambiarClave` (clave temporal, decisión 48)
 * es la única pantalla disponible. El mensaje de error de la política lo da el backend tal cual.
 */
@Component({
  selector: 'app-cambiar-contrasena',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    ReactiveFormsModule,
  ],
  templateUrl: './cambiar-contrasena.component.html',
  styleUrl: './cambiar-contrasena.component.scss',
})
export class CambiarContrasenaComponent implements ConDatosSinEnviar {
  private readonly auth = inject(AuthService);
  private readonly aviso = inject(AvisoService);
  private readonly msg = inject(MsgService);
  private readonly router = inject(Router);

  protected readonly minimo = CLAVE_MIN_CARACTERES;
  protected readonly matcherConfirmacion = new ConfirmacionMatcher();
  protected readonly forzado = inject(SessionService).debeCambiarClave;
  protected readonly ocultar = signal(true);
  protected readonly enviando = signal(false);
  /** Tras guardar, el formulario ya no cuenta como cambio sin guardar (A4). */
  private guardado = false;

  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      claveActual: ['', [Validators.required]],
      claveNueva: [
        '',
        [Validators.required, Validators.minLength(CLAVE_MIN_CARACTERES)],
      ],
      confirmacion: ['', [Validators.required]],
    },
    { validators: clavesCoinciden },
  );

  haySinEnviar(): boolean {
    return !this.guardado && this.form.dirty;
  }

  protected async guardar(): Promise<void> {
    if (this.enviando()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      // Si lo único que falla es la coincidencia, el aviso genérico de campos requeridos confunde.
      const soloCoincidencia = Object.values(this.form.controls).every(
        (c) => c.valid,
      );
      this.aviso.error(
        soloCoincidencia ? AVISO_CLAVES_NO_COINCIDEN : this.msg.errorForm,
      );
      return;
    }
    this.enviando.set(true);
    try {
      const { claveActual, claveNueva } = this.form.getRawValue();
      await firstValueFrom(this.auth.cambiarClave(claveActual, claveNueva));
      this.guardado = true;
      this.form.reset();
      this.aviso.exito('Contraseña cambiada');
      await this.router.navigate([RUTAS.INICIO]);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo cambiar la contraseña');
    } finally {
      this.enviando.set(false);
    }
  }
}

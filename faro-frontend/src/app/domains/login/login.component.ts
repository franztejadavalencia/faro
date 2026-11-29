import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';

import { RUTAS } from '@core/constants/rutas';
import {
  direccionInterna,
  PARAM_VOLVER_A,
} from '@core/utils/direccion-interna.util';
import { AuthService } from '@services/auth/auth.service';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';
import { MarcaComponent } from '@shared/components/marca/marca.component';

/** Aviso cuando la cuenta pide 2FA: las pantallas llegan en F5 (respuesta 1 y A6 de F4). */
export const AVISO_2FA_NO_DISPONIBLE =
  'Esta cuenta requiere verificación en dos pasos, que todavía no está disponible.';

@Component({
  selector: 'app-login',
  imports: [
    MarcaComponent,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    ReactiveFormsModule,
  ],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly aviso = inject(AvisoService);
  private readonly msg = inject(MsgService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  protected readonly ocultarClave = signal(true);
  protected readonly enviando = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    usuario: ['', [Validators.required]],
    clave: ['', [Validators.required]],
  });

  protected async ingresar(): Promise<void> {
    if (this.enviando()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    this.enviando.set(true);
    try {
      const { usuario, clave } = this.form.getRawValue();
      const respuesta = await firstValueFrom(
        this.auth.login(usuario.trim(), clave),
      );
      if (respuesta.estado !== 'OK') {
        // Descarta el token temporal y el estado que `login()` dejó en memoria.
        this.auth.cerrarSesion();
        this.form.controls.clave.reset();
        this.aviso.advertencia(AVISO_2FA_NO_DISPONIBLE);
        return;
      }
      this.aviso.exito(this.msg.loged);
      await this.router.navigateByUrl(this.destino());
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo ingresar');
    } finally {
      this.enviando.set(false);
    }
  }

  /** Con clave temporal, la única pantalla; si no, la dirección pedida antes del login o el inicio. */
  private destino(): string {
    if (this.session.debeCambiarClave()) return RUTAS.CAMBIAR_CONTRASENA;
    return (
      direccionInterna(this.route.snapshot.queryParamMap.get(PARAM_VOLVER_A)) ??
      RUTAS.INICIO
    );
  }
}

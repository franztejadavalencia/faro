import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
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
import { Configurar2faComponent } from './configurar-2fa/configurar-2fa.component';
import { Verificar2faComponent } from './verificar-2fa/verificar-2fa.component';

/**
 * Paso del login. Es **propio** del componente y no sale de `AuthService.estado2fa()`: al activar la
 * 2FA, `verificar2fa` borra ese estado y el login volvería a la clave antes de mostrar los códigos de
 * respaldo, que no se ven dos veces (F5, A1).
 */
export type PasoLogin = 'clave' | 'configurar' | 'verificar';

@Component({
  selector: 'app-login',
  imports: [
    Configurar2faComponent,
    MarcaComponent,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    ReactiveFormsModule,
    RouterLink,
    Verificar2faComponent,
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

  protected readonly paso = signal<PasoLogin>('clave');
  protected readonly rutaRegistro = RUTAS.REGISTRO;
  protected readonly ocultarClave = signal(true);
  protected readonly enviando = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    // Tras un registro cuyo login automático falló llega el correo en el `state` de la navegación (A1 de
    // V1): no queda en la URL ni en los logs del servidor. Solo el correo, nunca la clave.
    usuario: [this.usuarioPrecargado(), [Validators.required]],
    clave: ['', [Validators.required]],
  });

  private usuarioPrecargado(): string {
    const usuario = this.router.currentNavigation()?.extras.state?.['usuario'];
    return typeof usuario === 'string' ? usuario : '';
  }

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
        // El token temporal queda en memoria (decisión 123) para el paso que sigue.
        this.form.controls.clave.reset();
        this.paso.set(
          respuesta.estado === 'CONFIGURAR_2FA' ? 'configurar' : 'verificar',
        );
        return;
      }
      await this.entrar();
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo ingresar');
    } finally {
      this.enviando.set(false);
    }
  }

  /** Fin de la 2FA: la sesión ya está guardada. */
  protected async entrar(): Promise<void> {
    this.aviso.exito(this.msg.loged);
    await this.router.navigateByUrl(this.destino());
  }

  /** «Volver a ingresar»: descarta el token temporal y el estado de la 2FA. */
  protected volverALaClave(): void {
    this.auth.cerrarSesion();
    this.form.controls.clave.reset();
    this.paso.set('clave');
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

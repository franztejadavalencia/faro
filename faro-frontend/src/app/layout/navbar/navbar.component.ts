import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';

import { ROL_DUENO } from '@core/constants/roles';
import { RUTAS } from '@core/constants/rutas';
import { AuthService } from '@services/auth/auth.service';
import { SessionService } from '@services/auth/session.service';
import { PantallaService } from '@services/sistema/pantalla.service';

/**
 * Usuario y "Cerrar sesión", **siempre visible** (decisión 47): en celular queda solo el ícono, con
 * su `aria-label`. El menú de cuenta (cambiar contraseña) no sale con la clave temporal, porque esa
 * pantalla ya es la única disponible.
 */
@Component({
  selector: 'app-navbar',
  imports: [MatButtonModule, MatIconModule, MatMenuModule, RouterLink],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.scss',
})
export class NavbarComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  protected readonly usuario = this.session.usuario;
  protected readonly debeCambiarClave = this.session.debeCambiarClave;
  protected readonly celular = inject(PantallaService).celular;
  protected readonly rutaCambiarClave = RUTAS.CAMBIAR_CONTRASENA;
  protected readonly rutaSeguridad = RUTAS.CUENTA_SEGURIDAD;
  /** «Seguridad de la cuenta» (2FA) es del Dueño: el admin y los empleados reciben 403 de esa API. */
  protected readonly esDueno = computed(
    () => this.usuario()?.rol === ROL_DUENO,
  );

  /** Primero la sesión, después la ruta: así `cambiosSinEnviarGuard` no frena la salida (A3). */
  protected cerrarSesion(): void {
    this.auth.cerrarSesion();
    void this.router.navigate([RUTAS.LOGIN]);
  }
}

import { Component, ElementRef, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { filter } from 'rxjs';

import { HeaderComponent } from '@layout/header/header.component';
import { NavbarComponent } from '@layout/navbar/navbar.component';
import { SidebarComponent } from '@layout/sidebar/sidebar.component';
import { SessionService } from '@services/auth/session.service';
import { PantallaService } from '@services/sistema/pantalla.service';
import { MarcaComponent } from '@shared/components/marca/marca.component';

/**
 * Marco de la aplicación con sesión: menú lateral, barra superior y contenido. Con
 * `debeCambiarClave` va **reducido** (sin menú): solo se puede cambiar la contraseña o cerrar sesión
 * (decisión 48, respuesta 4 de F4).
 */
@Component({
  selector: 'app-layout',
  imports: [
    HeaderComponent,
    MarcaComponent,
    MatButtonModule,
    MatIconModule,
    MatSidenavModule,
    MatToolbarModule,
    NavbarComponent,
    RouterOutlet,
    SidebarComponent,
  ],
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.scss',
})
export class LayoutComponent {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly principal =
    viewChild.required<ElementRef<HTMLElement>>('principal');

  protected readonly reducido = this.session.debeCambiarClave;
  protected readonly menuAbierto = this.session.sidebarVisible;
  protected readonly angosta = inject(PantallaService).angosta;

  constructor() {
    // El que se desplaza es `.app-main`, no la ventana: el router no lo sube solo.
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.principal().nativeElement.scrollTo({ top: 0 }));
  }

  /** Fondo oscuro o Esc en el menú sobre el contenido. */
  protected alCerrarMenu(): void {
    if (this.menuAbierto()) this.session.ocultarSidebar();
  }

  protected alternarMenu(): void {
    this.session.toggleSidebar();
  }
}

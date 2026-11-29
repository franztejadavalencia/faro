import { Component, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';

import { ItemMenu } from '@models/auth/sesion.model';
import { SessionService } from '@services/auth/session.service';

/** ¿Alguna hoja del grupo es la ruta de `url`? (para abrirlo al entrar a una pantalla suya). */
export function contieneRuta(item: ItemMenu, url: string): boolean {
  const ruta = url.split(/[?#]/, 1)[0];
  return (item.hijos ?? []).some(
    (h) =>
      (h.route !== null &&
        (ruta === h.route || ruta.startsWith(`${h.route}/`))) ||
      contieneRuta(h, url),
  );
}

/**
 * Menú de la sesión (`ItemMenu`): un nodo con `hijos` es un grupo (expande y colapsa, no navega); uno
 * sin `hijos` es una hoja que navega por su `route`. Vale para cualquier profundidad. El backend ya lo
 * filtra por permisos. En pantalla angosta, elegir una hoja cierra el menú.
 */
@Component({
  selector: 'app-sidemenu',
  imports: [MatIconModule, NgTemplateOutlet, RouterLink, RouterLinkActive],
  templateUrl: './sidemenu.component.html',
  styleUrl: './sidemenu.component.scss',
})
export class SidemenuComponent {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  protected readonly menu = this.session.menu;
  private readonly expandidos = signal<ReadonlySet<string>>(
    new Set(
      this.session
        .menu()
        .filter((g) => contieneRuta(g, this.router.url))
        .map((g) => g.codigo),
    ),
  );

  protected esGrupo(item: ItemMenu): boolean {
    return !!item.hijos?.length;
  }

  protected estaExpandido(item: ItemMenu): boolean {
    return this.expandidos().has(item.codigo);
  }

  protected alternarGrupo(item: ItemMenu): void {
    const nuevo = new Set(this.expandidos());
    if (!nuevo.delete(item.codigo)) nuevo.add(item.codigo);
    this.expandidos.set(nuevo);
  }

  protected alElegirHoja(): void {
    this.session.ocultarSidebarSiAngosta();
  }
}

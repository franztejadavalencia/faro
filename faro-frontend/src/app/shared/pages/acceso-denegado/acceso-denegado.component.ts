import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { RUTAS } from '@core/constants/rutas';

/**
 * Pantalla a la que lleva `permisoGuard` cuando falta el permiso `ver` del módulo (F2). F4 registra
 * la ruta (`RUTAS.ACCESO_DENEGADO`) y la ajusta al mockup (respuesta 13 de F3).
 */
@Component({
  selector: 'app-acceso-denegado',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './acceso-denegado.component.html',
  styleUrl: './acceso-denegado.component.scss',
})
export class AccesoDenegadoComponent {
  protected readonly inicio = RUTAS.INICIO;
}

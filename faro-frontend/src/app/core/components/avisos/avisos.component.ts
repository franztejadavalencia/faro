import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { Component, inject } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';

import { AvisoTipo } from '@models/sistema/aviso.model';
import {
  AvisoService,
  COMPONENTE_AVISOS,
} from '@services/sistema/aviso.service';

const ICONO: Record<AvisoTipo, string> = {
  exito: 'check_circle',
  info: 'info',
  advertencia: 'warning',
  error: 'error',
};

/**
 * Pila de avisos (decisión 116), dibujada por `AvisoService` en un CDK Overlay: abajo a la
 * derecha; en pantalla angosta, todo el ancho. El tipo no se distingue solo por el color: lleva
 * ícono (y el error, título y "Copiar").
 */
@Component({
  selector: 'app-avisos',
  imports: [MatIcon, MatIconButton, MatButton],
  templateUrl: './avisos.component.html',
  styleUrl: './avisos.component.scss',
})
export class AvisosComponent {
  protected readonly avisoService = inject(AvisoService);
  protected readonly icono = ICONO;
}

/** Registra el componente de los avisos en `app.config.ts`. */
export function provideAvisos(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: COMPONENTE_AVISOS, useValue: AvisosComponent },
  ]);
}

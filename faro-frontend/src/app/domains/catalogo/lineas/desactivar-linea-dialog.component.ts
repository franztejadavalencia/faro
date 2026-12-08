import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { RouterLink } from '@angular/router';

import { Linea } from '../models/linea.model';

export interface DesactivarLineaData {
  linea: Linea;
}

/**
 * Confirmación de «Desactivar línea» (V2a, respuesta 6): explica qué pasa con el porcentaje del prorrateo
 * manual (decisiones 175 y 183) y enlaza a «Mi negocio», donde se vuelve a repartir. Cierra con `true` solo
 * al aceptar.
 */
@Component({
  selector: 'app-desactivar-linea-dialog',
  imports: [MatButtonModule, MatDialogModule, RouterLink],
  template: `
    <h1 mat-dialog-title>Desactivar línea</h1>
    <mat-dialog-content>
      <p>
        ¿Desactivar la línea «{{ data.linea.nombre }}»? Si tiene productos
        activos no se podrá.
      </p>
      <p>
        Si usa el prorrateo <strong>manual por línea</strong>, el porcentaje de
        esta línea se desactiva con ella y los porcentajes dejan de sumar 100:
        el cierre del mes se rechaza hasta que los vuelva a repartir en
        <a routerLink="/configuracion/negocio" (click)="cerrar(false)"
          >Mi negocio</a
        >.
      </p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button
        mat-raised-button
        type="button"
        class="boton-form-cancelar"
        (click)="cerrar(false)"
      >
        Cancelar
      </button>
      <button
        mat-raised-button
        type="button"
        class="boton-form-aceptar"
        (click)="cerrar(true)"
      >
        Desactivar
      </button>
    </mat-dialog-actions>
  `,
})
export class DesactivarLineaDialogComponent {
  protected readonly data = inject<DesactivarLineaData>(MAT_DIALOG_DATA);
  private readonly ref = inject(
    MatDialogRef<DesactivarLineaDialogComponent, boolean>,
  );

  protected cerrar(acepta: boolean): void {
    this.ref.close(acepta);
  }
}

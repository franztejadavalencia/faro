import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

export interface CerrarMesData {
  /** `AAAA-MM`. */
  mes: string;
  /** «Noviembre de 2026». */
  etiqueta: string;
  /** El criterio de prorrateo vigente, solo si el rol puede ver el negocio. */
  criterio: string | null;
  /** El enlace al cuadre solo se ofrece con `cuadre.ver`. */
  puedeVerCuadre: boolean;
}

/**
 * Confirmación de «Cerrar» (V9, respuesta 2): explica qué pasa al cerrar el mes, muestra el criterio de prorrateo
 * vigente (con `negocio.ver`) y enlaza al cuadre del mes (con `cuadre.ver`) para revisarlo antes. No consulta el
 * cuadre: el backend lo exige y su 400 nombra las igualdades que fallan. Cierra con `true` solo al aceptar.
 */
@Component({
  selector: 'app-cerrar-mes-dialog',
  imports: [MatButtonModule, MatDialogModule, MatIconModule, RouterLink],
  template: `
    <h1 mat-dialog-title>Cerrar {{ data.etiqueta }}</h1>
    <mat-dialog-content>
      <p>
        Al cerrar el mes se calcula y se guarda su resultado, y
        <strong
          >no se podrán registrar ni anular documentos con fecha de ese
          mes</strong
        >. El cierre exige que la contabilidad cuadre.
      </p>
      @if (data.criterio) {
        <p>
          Los gastos se reparten entre los productos con el criterio vigente:
          <strong>{{ data.criterio }}</strong
          >.
        </p>
      }
      <p>Solo se puede reabrir el último mes cerrado.</p>
      @if (data.puedeVerCuadre) {
        <p>
          <a
            [routerLink]="['/contabilidad/cuadre']"
            [queryParams]="{ mes: data.mes }"
            (click)="cerrar(false)"
          >
            <mat-icon class="enlace-icono">fact_check</mat-icon>
            Revisar el cuadre de {{ data.etiqueta }}
          </a>
        </p>
      }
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
        Cerrar el mes
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .enlace-icono {
      vertical-align: middle;
      width: 18px;
      height: 18px;
      font-size: 18px;
      margin-right: 4px;
    }
  `,
})
export class CerrarMesDialogComponent {
  protected readonly data = inject<CerrarMesData>(MAT_DIALOG_DATA);
  private readonly ref = inject(
    MatDialogRef<CerrarMesDialogComponent, boolean>,
  );

  protected cerrar(acepta: boolean): void {
    this.ref.close(acepta);
  }
}

import { Component, inject, signal } from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';

import { leerErrorApi } from '@core/utils/aviso.util';
import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';
import { OpcionMes } from '@shared/utils/mes.util';
import { CodigoRegimen, RegimenTributario } from '../models/regimen.model';
import { RegimenVigente } from '../models/negocio.model';
import { NegocioService } from '../services/negocio.service';
import { tasaComoPorcentaje } from '../utils/tasa.util';

export interface CambiarRegimenData {
  /** Regímenes distintos del vigente. */
  regimenes: RegimenTributario[];
  /** Meses que el backend aceptaría (del actual hacia atrás). */
  meses: OpcionMes[];
}

export const EXPLICACION_CONFLICTO =
  'Elija un mes posterior al último movimiento registrado. Si ya registró compras, ventas o gastos en el mes en curso, el cambio solo puede regir desde el mes siguiente, cuando llegue.';

/**
 * Cambio de régimen tributario (V1b, decisión 161): el régimen nuevo y el mes desde el que rige. No
 * recalcula nada ya registrado. El 409 del backend (ya hay documentos desde esa fecha) se muestra aquí
 * mismo, con su texto y qué hacer.
 */
@Component({
  selector: 'app-cambiar-regimen-dialog',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatRadioModule,
    MatSelectModule,
    ReactiveFormsModule,
  ],
  templateUrl: './cambiar-regimen-dialog.component.html',
  styles: `
    .cambio-opciones {
      display: flex;
      flex-direction: column;
      margin-bottom: 8px;
    }
    .cambio-texto {
      display: block;
      color: var(--mat-sys-on-surface-variant);
      font-size: 0.875rem;
    }
    .cambio-avisos {
      margin: 0 0 12px;
      padding-left: 20px;
      color: var(--mat-sys-on-surface-variant);
    }
    .cambio-alerta {
      display: flex;
      gap: 8px;
      margin: 0;
      padding: 8px 12px;
      border-left: 4px solid var(--faro-perdida);
    }
    .cambio-alerta mat-icon {
      flex: none;
      color: var(--faro-perdida);
    }
    .cambio-alerta p {
      margin: 0 0 4px;
    }
  `,
})
export class CambiarRegimenDialogComponent {
  private readonly aviso = inject(AvisoService);
  private readonly dialogRef = inject(
    MatDialogRef<CambiarRegimenDialogComponent, RegimenVigente>,
  );
  private readonly msg = inject(MsgService);
  private readonly servicio = inject(NegocioService);

  protected readonly data = inject<CambiarRegimenData>(MAT_DIALOG_DATA);
  protected readonly enviando = signal(false);
  /** Texto del 409 del backend, mostrado dentro del diálogo. */
  protected readonly conflicto = signal<string | null>(null);
  protected readonly explicacion = EXPLICACION_CONFLICTO;
  protected readonly tasa = tasaComoPorcentaje;
  protected readonly form = inject(NonNullableFormBuilder).group({
    regimen: [
      (this.data.regimenes.length === 1
        ? this.data.regimenes[0].codigo
        : '') as CodigoRegimen | '',
      [Validators.required],
    ],
    fechaDesde: [this.data.meses[0]?.valor ?? '', [Validators.required]],
  });

  protected async guardar(): Promise<void> {
    if (this.enviando()) return;
    const { regimen, fechaDesde } = this.form.getRawValue();
    if (this.form.invalid || regimen === '') {
      this.form.markAllAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    this.enviando.set(true);
    this.conflicto.set(null);
    try {
      const vigente = await firstValueFrom(
        this.servicio.cambiarRegimen({ regimen, fechaDesde }),
      );
      this.aviso.exito('Régimen cambiado.');
      this.dialogRef.close(vigente);
    } catch (error) {
      const leido = leerErrorApi(error);
      if (leido.estadoHttp === 409) {
        this.conflicto.set(leido.mensajes.join(' '));
      } else {
        this.aviso.errorApi(error, 'No se pudo cambiar el régimen');
      }
    } finally {
      this.enviando.set(false);
    }
  }
}

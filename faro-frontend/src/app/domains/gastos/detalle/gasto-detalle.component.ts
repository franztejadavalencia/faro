import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import {
  MotivoDialogComponent,
  MotivoDialogData,
} from '@shared/components/motivo-dialog/motivo-dialog.component';
import { MODULOS } from '@shared/constants/modulos';
import { FormatoFechaPipe } from '@shared/pipes/formato-fecha.pipe';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { textoDeFactura } from '@shared/utils/factura.util';
import { nombreDeMedioPago } from '@shared/utils/medio-pago.util';
import { Gasto } from '../models/gasto.model';
import { GastoService } from '../services/gasto.service';
import { MOTIVO_MAXIMO } from '../utils/gasto.util';

/**
 * Detalle de un gasto (V7, `/gastos/:id`): cabecera, el desglose (monto pagado, IVA y neto: el neto es lo que va a la
 * cuenta de la categoría) y, si es una copia, un enlace al gasto del que salió. «Anular» pide un motivo de hasta 500 y
 * confirma; se anula con **su misma fecha** (decisión 55) y el 400 del backend (mes cerrado, ya anulado) sale con su
 * texto. Un anulado no se anula otra vez.
 */
@Component({
  selector: 'app-gasto-detalle',
  imports: [
    FormatoFechaPipe,
    MatButtonModule,
    MatIconModule,
    MonedaPipe,
    RouterLink,
  ],
  templateUrl: './gasto-detalle.component.html',
  styleUrl: './gasto-detalle.component.scss',
})
export class GastoDetalleComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);
  private readonly servicio = inject(GastoService);
  private readonly session = inject(SessionService);

  protected readonly gasto = signal<Gasto | null>(null);
  protected readonly cargando = signal(false);
  protected readonly noEncontrado = signal(false);
  protected readonly anulando = signal(false);

  protected readonly puedeAnular = computed(
    () =>
      this.session.puedeAnular(MODULOS.GASTOS) &&
      !!this.gasto() &&
      !this.gasto()!.anulado,
  );

  protected readonly medio = nombreDeMedioPago;
  protected readonly factura = textoDeFactura;

  ngOnInit(): void {
    // Un enlace al gasto de origen cambia el `:id` sin crear el componente de nuevo.
    this.route.paramMap.subscribe((p) => {
      void this.cargar(Number(p.get('id')));
    });
  }

  protected async anular(): Promise<void> {
    const actual = this.gasto();
    if (!actual || this.anulando()) return;
    const motivo = await firstValueFrom(
      this.dialog
        .open<MotivoDialogComponent, MotivoDialogData, string>(
          MotivoDialogComponent,
          {
            data: {
              titulo: `Anular el gasto ${actual.numero}`,
              advertencia:
                'Se revierte su asiento con la misma fecha del gasto. No se puede deshacer.',
              accion: 'Anular',
              maxLength: MOTIVO_MAXIMO,
            },
            width: 'min(480px, 94vw)',
            disableClose: true,
          },
        )
        .afterClosed(),
    );
    if (!motivo) return;
    this.anulando.set(true);
    try {
      this.gasto.set(
        await firstValueFrom(this.servicio.anular(actual.idGasto, motivo)),
      );
      this.aviso.exito('Gasto anulado.');
    } catch (error) {
      // 400: mes cerrado o ya estaba anulado: el texto es el del backend.
      this.aviso.errorApi(error, 'No se pudo anular el gasto');
    } finally {
      this.anulando.set(false);
    }
  }

  private async cargar(id: number): Promise<void> {
    this.cargando.set(true);
    try {
      this.gasto.set(await firstValueFrom(this.servicio.obtener(id)));
      this.noEncontrado.set(false);
    } catch (error) {
      this.gasto.set(null);
      this.noEncontrado.set(
        error instanceof HttpErrorResponse && error.status === 404,
      );
      this.aviso.errorApi(error, 'No se pudo cargar el gasto');
    } finally {
      this.cargando.set(false);
    }
  }
}

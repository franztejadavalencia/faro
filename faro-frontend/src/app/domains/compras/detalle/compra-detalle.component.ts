import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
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
import { cantidadLegible } from '../../catalogo/utils/producto.util';
import { Compra } from '../models/compra.model';
import { CompraService } from '../services/compra.service';
import { OBSERVACION_MAXIMA } from '../utils/compra.util';

/**
 * Detalle de una compra (V4, `/compras/:id`): cabecera, líneas con producto y cantidad y, si llegan
 * (`compras.ver_costos`, decisión 205), precio unitario, importe, IVA, neto y costo unitario, más los totales.
 * «Anular» pide un motivo de hasta 500 y confirma (`MotivoDialogComponent`); el 400 del backend (mes cerrado,
 * salidas posteriores, ya anulada) se muestra con su texto. Una anulada no se anula otra vez.
 */
@Component({
  selector: 'app-compra-detalle',
  imports: [
    FormatoFechaPipe,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MonedaPipe,
    RouterLink,
  ],
  templateUrl: './compra-detalle.component.html',
  styleUrl: './compra-detalle.component.scss',
})
export class CompraDetalleComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);
  private readonly servicio = inject(CompraService);
  private readonly session = inject(SessionService);

  protected readonly compra = signal<Compra | null>(null);
  protected readonly cargando = signal(false);
  protected readonly noEncontrado = signal(false);
  protected readonly anulando = signal(false);

  protected readonly puedeAnular = computed(
    () =>
      this.session.puedeAnular(MODULOS.COMPRAS) &&
      !!this.compra() &&
      !this.compra()!.anulado,
  );
  /** Los montos se pintan solo si el backend los envió. */
  protected readonly hayCostos = computed(() =>
    (this.compra()?.lineas ?? []).some(
      (l) => l.precioUnitario !== undefined || l.bruto !== undefined,
    ),
  );
  protected readonly columnas = computed(() => [
    'codigo',
    'nombre',
    'cantidad',
    ...(this.hayCostos() ? ['precio', 'importe', 'iva', 'neto', 'costo'] : []),
  ]);

  protected readonly medio = nombreDeMedioPago;
  protected readonly factura = textoDeFactura;
  protected readonly cantidad = cantidadLegible;

  private id = 0;

  ngOnInit(): void {
    this.id = Number(this.route.snapshot.paramMap.get('id'));
    void this.cargar();
  }

  protected async anular(): Promise<void> {
    const actual = this.compra();
    if (!actual || this.anulando()) return;
    const motivo = await firstValueFrom(
      this.dialog
        .open<MotivoDialogComponent, MotivoDialogData, string>(
          MotivoDialogComponent,
          {
            data: {
              titulo: `Anular la compra ${actual.numero}`,
              advertencia:
                'Se revierten su entrada de stock y su asiento. No se puede deshacer.',
              accion: 'Anular',
              maxLength: OBSERVACION_MAXIMA,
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
      this.compra.set(
        await firstValueFrom(this.servicio.anular(actual.idCompra, motivo)),
      );
      this.aviso.exito('Compra anulada.');
    } catch (error) {
      // 400: mes cerrado, hay salidas posteriores de esos productos o ya estaba anulada: texto del backend.
      this.aviso.errorApi(error, 'No se pudo anular la compra');
    } finally {
      this.anulando.set(false);
    }
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.compra.set(await firstValueFrom(this.servicio.obtener(this.id)));
      this.noEncontrado.set(false);
    } catch (error) {
      this.noEncontrado.set(
        error instanceof HttpErrorResponse && error.status === 404,
      );
      this.aviso.errorApi(error, 'No se pudo cargar la compra');
    } finally {
      this.cargando.set(false);
    }
  }
}

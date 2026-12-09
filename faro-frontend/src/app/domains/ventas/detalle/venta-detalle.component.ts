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
import { cantidadLegible } from '../../catalogo/utils/producto.util';
import { Venta } from '../models/venta.model';
import { VentaService } from '../services/venta.service';
import { nombreDeMedioPagoPos } from '../utils/carrito.util';
import { nombreDeTipoVenta } from '../utils/venta.util';

const MOTIVO_MAXIMO = 500;

/**
 * Detalle de una venta (V6, `/ventas/:id`, del POS o resumida): cabecera, líneas por su unidad con el importe
 * cobrado, el IVA, el IT y la venta neta y, si llega (`ventas.ver_costos`, decisión 49), el costo. «Anular» pide un
 * motivo de hasta 500 y confirma; el 400 del backend (mes cerrado, la fecha de la anulación cae en otro mes, ya
 * anulada) se muestra con su texto. Una venta del POS ofrece su comprobante (con `pos.ver`).
 */
@Component({
  selector: 'app-venta-detalle',
  imports: [
    FormatoFechaPipe,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MonedaPipe,
    RouterLink,
  ],
  templateUrl: './venta-detalle.component.html',
  styleUrl: './venta-detalle.component.scss',
})
export class VentaDetalleComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);
  private readonly servicio = inject(VentaService);
  private readonly session = inject(SessionService);

  protected readonly venta = signal<Venta | null>(null);
  protected readonly cargando = signal(false);
  protected readonly noEncontrado = signal(false);
  protected readonly anulando = signal(false);

  protected readonly puedeAnular = computed(
    () =>
      this.session.puedeAnular(MODULOS.VENTAS) &&
      !!this.venta() &&
      !this.venta()!.anulado,
  );
  protected readonly verComprobante = computed(
    () => this.venta()?.tipo === 'POS' && this.session.puedeVer(MODULOS.POS),
  );
  /** El costo se pinta solo si el backend lo envió. */
  protected readonly hayCostos = computed(() =>
    (this.venta()?.lineas ?? []).some((l) => l.costo !== undefined),
  );
  protected readonly columnas = computed(() => [
    'codigo',
    'nombre',
    'cantidad',
    'precio',
    'cobrado',
    'iva',
    'it',
    'neto',
    ...(this.hayCostos() ? ['costo'] : []),
  ]);

  protected readonly tipo = nombreDeTipoVenta;
  protected readonly medio = nombreDeMedioPagoPos;
  protected readonly cantidad = cantidadLegible;

  private id = 0;

  ngOnInit(): void {
    this.id = Number(this.route.snapshot.paramMap.get('id'));
    void this.cargar();
  }

  protected async anular(): Promise<void> {
    const actual = this.venta();
    if (!actual || this.anulando()) return;
    const motivo = await firstValueFrom(
      this.dialog
        .open<MotivoDialogComponent, MotivoDialogData, string>(
          MotivoDialogComponent,
          {
            data: {
              titulo: `Anular la venta ${actual.numero}`,
              advertencia:
                'Se repone el stock y se revierte su asiento. No se puede deshacer.',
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
      this.venta.set(
        await firstValueFrom(this.servicio.anular(actual.idVenta, motivo)),
      );
      this.aviso.exito('Venta anulada.');
    } catch (error) {
      // 400: mes cerrado, la fecha de la anulación cae en otro mes o ya estaba anulada: texto del backend.
      this.aviso.errorApi(error, 'No se pudo anular la venta');
    } finally {
      this.anulando.set(false);
    }
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.venta.set(await firstValueFrom(this.servicio.obtener(this.id)));
      this.noEncontrado.set(false);
    } catch (error) {
      this.noEncontrado.set(
        error instanceof HttpErrorResponse && error.status === 404,
      );
      this.aviso.errorApi(error, 'No se pudo cargar la venta');
    } finally {
      this.cargando.set(false);
    }
  }
}

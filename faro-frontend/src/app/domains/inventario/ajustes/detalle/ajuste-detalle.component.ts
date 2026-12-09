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
import { cantidadLegible } from '../../../catalogo/utils/producto.util';
import { Ajuste } from '../../models/ajuste.model';
import { AjusteInventarioService } from '../../services/ajuste-inventario.service';
import { nombreDeTipoAjuste, MOTIVO_MAXIMO } from '../../utils/ajuste.util';

/**
 * Detalle de un ajuste (V3b, `/ajustes-inventario/:id`): cabecera, líneas con su signo (entrada o salida) y,
 * si llegan (`ajustes_inventario.ver_costos`), costo y valor. «Anular» pide un motivo de hasta 500 y confirma
 * (`MotivoDialogComponent`); el 400 del backend (mes cerrado, salidas posteriores, ya anulado) se muestra
 * con su texto. Un ajuste anulado no se anula otra vez.
 */
@Component({
  selector: 'app-ajuste-detalle',
  imports: [
    FormatoFechaPipe,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MonedaPipe,
    RouterLink,
  ],
  templateUrl: './ajuste-detalle.component.html',
  styleUrl: './ajuste-detalle.component.scss',
})
export class AjusteDetalleComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);
  private readonly servicio = inject(AjusteInventarioService);
  private readonly session = inject(SessionService);

  protected readonly ajuste = signal<Ajuste | null>(null);
  protected readonly cargando = signal(false);
  protected readonly noEncontrado = signal(false);
  protected readonly anulando = signal(false);

  protected readonly puedeAnular = computed(
    () =>
      this.session.puedeAnular(MODULOS.AJUSTES_INVENTARIO) &&
      !!this.ajuste() &&
      !this.ajuste()!.anulado,
  );
  /** Costo y valor: se pintan solo si el backend los envió. */
  protected readonly hayCostos = computed(() =>
    (this.ajuste()?.lineas ?? []).some(
      (l) => l.costoUnitario !== undefined || l.valor !== undefined,
    ),
  );
  protected readonly columnas = computed(() => [
    'codigo',
    'nombre',
    'movimiento',
    'cantidad',
    ...(this.hayCostos() ? ['costo', 'valor'] : []),
  ]);

  protected readonly tipo = nombreDeTipoAjuste;
  protected readonly cantidad = cantidadLegible;

  private id = 0;

  ngOnInit(): void {
    this.id = Number(this.route.snapshot.paramMap.get('id'));
    void this.cargar();
  }

  protected async anular(): Promise<void> {
    const actual = this.ajuste();
    if (!actual || this.anulando()) return;
    const motivo = await firstValueFrom(
      this.dialog
        .open<MotivoDialogComponent, MotivoDialogData, string>(
          MotivoDialogComponent,
          {
            data: {
              titulo: `Anular el ajuste ${actual.numero}`,
              advertencia:
                'Se revierten sus movimientos del kardex. No se puede deshacer.',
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
      this.ajuste.set(
        await firstValueFrom(
          this.servicio.anular(actual.idAjusteInventario, motivo),
        ),
      );
      this.aviso.exito('Ajuste anulado.');
    } catch (error) {
      // 400: mes cerrado, hay salidas posteriores o ya estaba anulado: el texto es el del backend.
      this.aviso.errorApi(error, 'No se pudo anular el ajuste');
    } finally {
      this.anulando.set(false);
    }
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.ajuste.set(await firstValueFrom(this.servicio.obtener(this.id)));
      this.noEncontrado.set(false);
    } catch (error) {
      this.noEncontrado.set(
        error instanceof HttpErrorResponse && error.status === 404,
      );
      this.aviso.errorApi(error, 'No se pudo cargar el ajuste');
    } finally {
      this.cargando.set(false);
    }
  }
}

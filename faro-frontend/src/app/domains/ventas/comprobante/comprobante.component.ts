import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MODULOS } from '@shared/constants/modulos';
import { FormatoFechaPipe } from '@shared/pipes/formato-fecha.pipe';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { cantidadLegible } from '../../catalogo/utils/producto.util';
import { Comprobante } from '../models/pos.model';
import { PosService } from '../services/pos.service';
import { nombreDeMedioPagoPos } from '../utils/carrito.util';

/**
 * Comprobante interno de una venta del POS (V5, `/pos/comprobante/:id`): lo que trae el backend, sin costos y con
 * la leyenda de que **no es una factura** (spec §4.6). «Imprimir» usa el diálogo del navegador; los estilos
 * `@media print` globales (`styles/_impresion.scss`) ocultan el menú y la barra y dejan solo el comprobante en un
 * ancho de ticket. Sirve también para reimprimir. Una venta que no es del POS da 404 y se explica.
 *
 * Las líneas no traen la unidad del producto, así que la cantidad se ve como llega (3 decimales).
 */
@Component({
  selector: 'app-comprobante',
  imports: [
    FormatoFechaPipe,
    MatButtonModule,
    MatIconModule,
    MonedaPipe,
    RouterLink,
  ],
  templateUrl: './comprobante.component.html',
  styleUrl: './comprobante.component.scss',
})
export class ComprobanteComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly route = inject(ActivatedRoute);
  private readonly servicio = inject(PosService);
  private readonly session = inject(SessionService);

  protected readonly comprobante = signal<Comprobante | null>(null);
  protected readonly cargando = signal(false);
  protected readonly noEncontrado = signal(false);
  protected readonly puedeVender = computed(() =>
    this.session.puedeCrear(MODULOS.POS),
  );

  protected readonly medio = nombreDeMedioPagoPos;
  protected readonly cantidad = (valor: string): string =>
    cantidadLegible(valor, 'KILOGRAMO');

  private id = 0;

  ngOnInit(): void {
    this.id = Number(this.route.snapshot.paramMap.get('id'));
    void this.cargar();
  }

  protected imprimir(): void {
    window.print();
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.comprobante.set(
        await firstValueFrom(this.servicio.comprobante(this.id)),
      );
      this.noEncontrado.set(false);
    } catch (error) {
      this.noEncontrado.set(
        error instanceof HttpErrorResponse && error.status === 404,
      );
      this.aviso.errorApi(error, 'No se pudo cargar el comprobante');
    } finally {
      this.cargando.set(false);
    }
  }
}

import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { format, isAfter, isValid, parseISO } from 'date-fns';
import { firstValueFrom } from 'rxjs';

import { TAMANO_PAGINA } from '@models/http/pagina.model';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { FormatoFechaPipe } from '@shared/pipes/formato-fecha.pipe';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { DocumentoKardex, Kardex } from '../models/inventario.model';
import { InventarioService } from '../services/inventario.service';
import { cantidadLegible } from '../../catalogo/utils/producto.util';
import {
  etiquetaDeDocumento,
  moduloDeDocumento,
  rutaDeDocumento,
} from '../utils/inventario.util';

const aIso = (fecha: Date | null): string | undefined =>
  fecha && isValid(fecha) ? format(fecha, 'yyyy-MM-dd') : undefined;
const deIso = (texto: string): Date | null => {
  const fecha = parseISO(texto);
  return isValid(fecha) ? fecha : null;
};

/**
 * Kardex de un producto (V3a, `/inventario/kardex/:idProducto`, módulo `inventario`): saldo anterior,
 * movimientos del rango en orden cronológico y el saldo después de cada uno. Sin rango el backend usa el
 * mes en curso en La Paz y lo devuelve: el selector de fechas se llena con eso. Costos, valores y saldo
 * valorado solo se pintan si el backend los envía (decisión 100). Una anulación lleva ícono y texto.
 */
@Component({
  selector: 'app-kardex',
  imports: [
    FormatoFechaPipe,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatTableModule,
    MonedaPipe,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './kardex.component.html',
  styleUrl: './kardex.component.scss',
})
export class KardexComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly route = inject(ActivatedRoute);
  private readonly servicio = inject(InventarioService);
  private readonly session = inject(SessionService);

  protected readonly tamano = TAMANO_PAGINA;
  protected readonly kardex = signal<Kardex | null>(null);
  protected readonly pagina = signal(1);
  protected readonly cargando = signal(false);
  /** El producto no existe (404): se explica en la pantalla además del aviso. */
  protected readonly noEncontrado = signal(false);
  /** «Desde» posterior a «hasta»: no se consulta. */
  protected readonly fechasInvalidas = signal(false);

  protected readonly form = inject(FormBuilder).group({
    desde: [null as Date | null],
    hasta: [null as Date | null],
  });

  protected readonly items = computed(() => this.kardex()?.items ?? []);
  protected readonly hayCostos = computed(() => {
    const k = this.kardex();
    return (
      !!k &&
      (k.saldoAnterior.valor !== undefined ||
        k.items.some(
          (m) => m.costoUnitario !== undefined || m.valor !== undefined,
        ))
    );
  });
  protected readonly columnas = computed(() => [
    'fecha',
    'tipo',
    'documento',
    'cantidad',
    ...(this.hayCostos() ? ['costo', 'valor'] : []),
    'saldo',
    ...(this.hayCostos() ? ['saldoValor'] : []),
  ]);

  protected readonly etiqueta = etiquetaDeDocumento;
  protected readonly ruta = rutaDeDocumento;

  /** Las cantidades se ven por la unidad del producto (entera en «Unidad»). */
  protected readonly cantidad = (valor: string): string =>
    cantidadLegible(valor, this.kardex()?.producto.unidad ?? 'KILOGRAMO');

  /** El documento se abre solo si el rol puede ver su módulo; si no, queda como texto (V9). */
  protected puedeAbrir(documento: DocumentoKardex): boolean {
    return this.session.puedeVer(moduloDeDocumento(documento));
  }

  private idProducto = 0;

  ngOnInit(): void {
    this.idProducto = Number(this.route.snapshot.paramMap.get('idProducto'));
    void this.consultar();
  }

  protected buscar(): void {
    const { desde, hasta } = this.form.getRawValue();
    this.fechasInvalidas.set(!!desde && !!hasta && isAfter(desde, hasta));
    if (this.fechasInvalidas()) return;
    this.pagina.set(1);
    void this.consultar();
  }

  protected cambiarPagina(evento: PageEvent): void {
    this.pagina.set(evento.pageIndex + 1);
    void this.consultar();
  }

  private async consultar(): Promise<void> {
    this.cargando.set(true);
    const { desde, hasta } = this.form.getRawValue();
    try {
      const kardex = await firstValueFrom(
        this.servicio.kardex(this.idProducto, {
          desde: aIso(desde),
          hasta: aIso(hasta),
          pagina: this.pagina(),
          tamano: this.tamano,
        }),
      );
      this.kardex.set(kardex);
      this.noEncontrado.set(false);
      // El rango por defecto lo decide el backend (mes en curso en La Paz): se muestra lo que usó.
      this.form.patchValue(
        { desde: deIso(kardex.desde), hasta: deIso(kardex.hasta) },
        { emitEvent: false },
      );
    } catch (error) {
      this.noEncontrado.set(
        error instanceof HttpErrorResponse && error.status === 404,
      );
      this.aviso.errorApi(error, 'No se pudo cargar el kardex');
    } finally {
      this.cargando.set(false);
    }
  }
}

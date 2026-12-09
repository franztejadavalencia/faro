import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTableModule } from '@angular/material/table';
import { format, isAfter, isValid } from 'date-fns';
import { firstValueFrom } from 'rxjs';

import { TAMANO_PAGINA } from '@models/http/pagina.model';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MODULOS } from '@shared/constants/modulos';
import { FormatoFechaPipe } from '@shared/pipes/formato-fecha.pipe';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { textoDeFactura } from '@shared/utils/factura.util';
import { nombreDeMedioPago } from '@shared/utils/medio-pago.util';
import { Proveedor } from '../../catalogo/models/proveedor.model';
import { ProveedorService } from '../../catalogo/services/proveedor.service';
import { CompraResumen } from '../models/compra.model';
import { CompraService } from '../services/compra.service';

/** Tope del backend por página: los proveedores activos se piden de una vez. */
const PROVEEDORES_MAXIMOS = 100;

const aIso = (fecha: Date | null): string | undefined =>
  fecha && isValid(fecha) ? format(fecha, 'yyyy-MM-dd') : undefined;

/**
 * Compras (V4, `/compras`, módulo `compras`): lista paginada en el servidor. Sin filtros el backend muestra el
 * mes en curso y sin anuladas; el rango, el proveedor y «Ver también las anuladas» lo cambian. El total pagado
 * solo se pinta si llega (`compras.ver_costos`, decisión 205). «Nueva compra» se oculta sin `crear`. El filtro
 * por proveedor es una ayuda: sin `proveedores.ver` no aparece (y no se pide nada que dé 403).
 */
@Component({
  selector: 'app-compras',
  imports: [
    FormatoFechaPipe,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTableModule,
    MonedaPipe,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './compras.component.html',
  styleUrl: './compras.component.scss',
})
export class ComprasComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly proveedoresServicio = inject(ProveedorService);
  private readonly servicio = inject(CompraService);
  private readonly session = inject(SessionService);

  protected readonly tamano = TAMANO_PAGINA;
  protected readonly compras = signal<CompraResumen[]>([]);
  protected readonly total = signal(0);
  protected readonly pagina = signal(1);
  protected readonly cargando = signal(false);
  protected readonly fechasInvalidas = signal(false);
  protected readonly filtrado = signal(false);
  protected readonly proveedores = signal<Proveedor[]>([]);

  protected readonly form = inject(FormBuilder).group({
    desde: [null as Date | null],
    hasta: [null as Date | null],
    idProveedor: [null as number | null],
    incluirAnulados: [false],
  });

  protected readonly puedeCrear = computed(() =>
    this.session.puedeCrear(MODULOS.COMPRAS),
  );
  /** El total se pinta solo si el backend lo envió (`compras.ver_costos`). */
  protected readonly hayCostos = computed(() =>
    this.compras().some((c) => c.totalBruto !== undefined),
  );
  protected readonly columnas = computed(() => [
    'numero',
    'fecha',
    'proveedor',
    'factura',
    'medio',
    'lineas',
    ...(this.hayCostos() ? ['total'] : []),
    'estado',
    'acciones',
  ]);

  protected readonly medio = nombreDeMedioPago;
  protected readonly factura = textoDeFactura;

  ngOnInit(): void {
    void this.cargar();
    void this.cargarProveedores();
  }

  protected buscar(): void {
    const { desde, hasta } = this.form.getRawValue();
    this.fechasInvalidas.set(!!desde && !!hasta && isAfter(desde, hasta));
    if (this.fechasInvalidas()) return;
    this.pagina.set(1);
    void this.cargar();
  }

  protected limpiar(): void {
    this.form.reset({ incluirAnulados: false });
    this.fechasInvalidas.set(false);
    this.pagina.set(1);
    void this.cargar();
  }

  protected cambiarPagina(evento: PageEvent): void {
    this.pagina.set(evento.pageIndex + 1);
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    const v = this.form.getRawValue();
    this.filtrado.set(
      !!(v.desde || v.hasta || v.idProveedor || v.incluirAnulados),
    );
    this.cargando.set(true);
    try {
      const pagina = await firstValueFrom(
        this.servicio.listar({
          desde: aIso(v.desde),
          hasta: aIso(v.hasta),
          idProveedor: v.idProveedor ?? undefined,
          incluirAnulados: v.incluirAnulados || undefined,
          pagina: this.pagina(),
          tamano: this.tamano,
        }),
      );
      this.compras.set(pagina.items);
      this.total.set(pagina.total);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron cargar las compras');
    } finally {
      this.cargando.set(false);
    }
  }

  private async cargarProveedores(): Promise<void> {
    if (!this.session.puedeVer(MODULOS.PROVEEDORES)) return;
    try {
      const pagina = await firstValueFrom(
        this.proveedoresServicio.listar({ tamano: PROVEEDORES_MAXIMOS }),
      );
      this.proveedores.set(pagina.items);
    } catch {
      this.proveedores.set([]);
    }
  }
}

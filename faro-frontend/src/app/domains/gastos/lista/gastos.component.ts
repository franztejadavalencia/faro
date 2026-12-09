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
import { CategoriaGasto } from '../../negocio/models/categoria-gasto.model';
import { CategoriaGastoService } from '../../negocio/services/categoria-gasto.service';
import { Gasto, ResumenGastos } from '../models/gasto.model';
import { GastoService } from '../services/gasto.service';

const aIso = (fecha: Date | null): string | undefined =>
  fecha && isValid(fecha) ? format(fecha, 'yyyy-MM-dd') : undefined;

/**
 * Gastos (V7, `/gastos`, módulo `gastos`): lista paginada en el servidor. Sin filtros el backend muestra el **mes en
 * curso** y sin anulados; el rango, la categoría, la factura, «Solo los que se repiten cada mes» y «Ver también los
 * anulados» lo cambian. Arriba, el resumen **de todo el filtro** (sin anulados) que calcula el backend. El filtro por
 * categoría es una ayuda: sin `categorias_gasto.ver` no aparece. «Nuevo gasto» y «Copiar del mes anterior» se
 * ocultan sin `crear`. Un gasto no tiene `ver_costos`: los montos se muestran siempre.
 */
@Component({
  selector: 'app-gastos',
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
  templateUrl: './gastos.component.html',
  styleUrl: './gastos.component.scss',
})
export class GastosComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly categoriasServicio = inject(CategoriaGastoService);
  private readonly servicio = inject(GastoService);
  private readonly session = inject(SessionService);

  protected readonly tamano = TAMANO_PAGINA;
  protected readonly gastos = signal<Gasto[]>([]);
  protected readonly resumen = signal<ResumenGastos | null>(null);
  protected readonly total = signal(0);
  protected readonly pagina = signal(1);
  protected readonly cargando = signal(false);
  protected readonly fechasInvalidas = signal(false);
  protected readonly filtrado = signal(false);
  protected readonly categorias = signal<CategoriaGasto[]>([]);

  protected readonly form = inject(FormBuilder).group({
    desde: [null as Date | null],
    hasta: [null as Date | null],
    idCategoriaGasto: [null as number | null],
    conFactura: [null as boolean | null],
    soloRecurrentes: [false],
    incluirAnulados: [false],
  });

  protected readonly puedeCrear = computed(() =>
    this.session.puedeCrear(MODULOS.GASTOS),
  );
  protected readonly columnas = [
    'numero',
    'fecha',
    'categoria',
    'descripcion',
    'factura',
    'medio',
    'monto',
    'recurrente',
    'estado',
    'acciones',
  ];

  protected readonly factura = textoDeFactura;
  protected readonly medio = nombreDeMedioPago;

  ngOnInit(): void {
    void this.cargar();
    void this.cargarCategorias();
  }

  protected buscar(): void {
    const { desde, hasta } = this.form.getRawValue();
    this.fechasInvalidas.set(!!desde && !!hasta && isAfter(desde, hasta));
    if (this.fechasInvalidas()) return;
    this.pagina.set(1);
    void this.cargar();
  }

  protected limpiar(): void {
    this.form.reset({ soloRecurrentes: false, incluirAnulados: false });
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
      !!(
        v.desde ||
        v.hasta ||
        v.idCategoriaGasto ||
        v.conFactura !== null ||
        v.soloRecurrentes ||
        v.incluirAnulados
      ),
    );
    this.cargando.set(true);
    try {
      const pagina = await firstValueFrom(
        this.servicio.listar({
          desde: aIso(v.desde),
          hasta: aIso(v.hasta),
          idCategoriaGasto: v.idCategoriaGasto ?? undefined,
          conFactura: v.conFactura ?? undefined,
          soloRecurrentes: v.soloRecurrentes || undefined,
          incluirAnulados: v.incluirAnulados || undefined,
          pagina: this.pagina(),
          tamano: this.tamano,
        }),
      );
      this.gastos.set(pagina.items);
      this.total.set(pagina.total);
      this.resumen.set(pagina.resumen);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron cargar los gastos');
    } finally {
      this.cargando.set(false);
    }
  }

  /** Solo con `categorias_gasto.ver`: sin él no se pide nada que dé 403. Incluye las desactivadas (hay gastos de ellas). */
  private async cargarCategorias(): Promise<void> {
    if (!this.session.puedeVer(MODULOS.CATEGORIAS_GASTO)) return;
    try {
      this.categorias.set(
        await firstValueFrom(this.categoriasServicio.listar(true)),
      );
    } catch {
      this.categorias.set([]);
    }
  }
}

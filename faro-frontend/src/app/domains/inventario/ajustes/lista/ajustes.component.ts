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
import { AjusteResumen, TipoAjuste } from '../../models/ajuste.model';
import { AjusteInventarioService } from '../../services/ajuste-inventario.service';
import { nombreDeTipoAjuste, TIPOS_AJUSTE } from '../../utils/ajuste.util';

const aIso = (fecha: Date | null): string | undefined =>
  fecha && isValid(fecha) ? format(fecha, 'yyyy-MM-dd') : undefined;

/**
 * Ajustes de inventario (V3b, `/ajustes-inventario`, módulo `ajustes_inventario`): lista paginada en el
 * servidor. Sin filtros el backend muestra el mes en curso y sin anulados; el rango, el tipo y «Ver también
 * los anulados» lo cambian. El total solo se pinta si llega (`ver_costos`). «Nuevo ajuste» y «Cargar
 * inventario inicial» se ocultan sin `crear`.
 */
@Component({
  selector: 'app-ajustes',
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
  templateUrl: './ajustes.component.html',
  styleUrl: './ajustes.component.scss',
})
export class AjustesComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly servicio = inject(AjusteInventarioService);
  private readonly session = inject(SessionService);

  protected readonly tamano = TAMANO_PAGINA;
  protected readonly ajustes = signal<AjusteResumen[]>([]);
  protected readonly total = signal(0);
  protected readonly pagina = signal(1);
  protected readonly cargando = signal(false);
  protected readonly fechasInvalidas = signal(false);
  protected readonly filtrado = signal(false);

  protected readonly form = inject(FormBuilder).group({
    desde: [null as Date | null],
    hasta: [null as Date | null],
    tipo: [null as TipoAjuste | null],
    incluirAnulados: [false],
  });

  protected readonly tipos = TIPOS_AJUSTE;
  protected readonly tipo = nombreDeTipoAjuste;
  protected readonly puedeCrear = computed(() =>
    this.session.puedeCrear(MODULOS.AJUSTES_INVENTARIO),
  );

  /** El total se pinta solo si el backend lo envió (`ajustes_inventario.ver_costos`). */
  protected readonly hayCostos = computed(() =>
    this.ajustes().some((a) => a.totalValor !== undefined),
  );
  protected readonly columnas = computed(() => [
    'numero',
    'fecha',
    'tipo',
    'motivo',
    'lineas',
    ...(this.hayCostos() ? ['total'] : []),
    'estado',
    'acciones',
  ]);

  ngOnInit(): void {
    void this.cargar();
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
    this.filtrado.set(!!(v.desde || v.hasta || v.tipo || v.incluirAnulados));
    this.cargando.set(true);
    try {
      const pagina = await firstValueFrom(
        this.servicio.listar({
          desde: aIso(v.desde),
          hasta: aIso(v.hasta),
          tipo: v.tipo ?? undefined,
          incluirAnulados: v.incluirAnulados || undefined,
          pagina: this.pagina(),
          tamano: this.tamano,
        }),
      );
      this.ajustes.set(pagina.items);
      this.total.set(pagina.total);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron cargar los ajustes');
    } finally {
      this.cargando.set(false);
    }
  }
}

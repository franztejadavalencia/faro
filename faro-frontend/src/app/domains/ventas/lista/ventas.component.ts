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
import { format, isAfter, isValid, parseISO } from 'date-fns';
import { firstValueFrom } from 'rxjs';

import { TAMANO_PAGINA } from '@models/http/pagina.model';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MODULOS } from '@shared/constants/modulos';
import { FormatoFechaPipe } from '@shared/pipes/formato-fecha.pipe';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import {
  rangoDeHoy,
  rangoDelMes,
  RangoDeFechas,
} from '@shared/utils/rango-fechas.util';
import { Usuario } from '../../usuario/models/usuario.model';
import { UsuarioService } from '../../usuario/services/usuario.service';
import { ResumenVentas, TipoVenta, VentaResumen } from '../models/venta.model';
import { VentaService } from '../services/venta.service';
import { nombreDeMedioPagoPos } from '../utils/carrito.util';
import { nombreDeTipoVenta, TIPOS_VENTA } from '../utils/venta.util';

const aIso = (fecha: Date | null): string | undefined =>
  fecha && isValid(fecha) ? format(fecha, 'yyyy-MM-dd') : undefined;
const deIso = (texto: string): Date | null => {
  const fecha = parseISO(texto);
  return isValid(fecha) ? fecha : null;
};

/**
 * Ventas (V6, `/ventas`, módulo `ventas`): lista paginada en el servidor. Sin fechas el backend muestra **hoy** y
 * sin anuladas; los atajos «Hoy» y «Este mes», el rango, el empleado, el tipo y «Ver también las anuladas» lo
 * cambian. Arriba, el resumen **de todo el filtro** (sin anuladas) que calcula el backend. El filtro por empleado es
 * una ayuda: sin `usuarios.ver` no aparece. «Venta manual» se oculta sin `crear`.
 */
@Component({
  selector: 'app-ventas',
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
  templateUrl: './ventas.component.html',
  styleUrl: './ventas.component.scss',
})
export class VentasComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly servicio = inject(VentaService);
  private readonly session = inject(SessionService);
  private readonly usuariosServicio = inject(UsuarioService);

  protected readonly tamano = TAMANO_PAGINA;
  protected readonly ventas = signal<VentaResumen[]>([]);
  protected readonly resumen = signal<ResumenVentas | null>(null);
  protected readonly total = signal(0);
  protected readonly pagina = signal(1);
  protected readonly cargando = signal(false);
  protected readonly fechasInvalidas = signal(false);
  protected readonly filtrado = signal(false);
  protected readonly usuarios = signal<Usuario[]>([]);

  protected readonly form = inject(FormBuilder).group({
    desde: [null as Date | null],
    hasta: [null as Date | null],
    idUsuario: [null as number | null],
    tipo: [null as TipoVenta | null],
    incluirAnulados: [false],
  });

  protected readonly tipos = TIPOS_VENTA;
  protected readonly tipo = nombreDeTipoVenta;
  protected readonly medio = nombreDeMedioPagoPos;
  protected readonly puedeCrear = computed(() =>
    this.session.puedeCrear(MODULOS.VENTAS),
  );
  protected readonly columnas = [
    'numero',
    'fecha',
    'tipo',
    'vendedor',
    'medio',
    'lineas',
    'cobrado',
    'neto',
    'estado',
    'acciones',
  ];

  ngOnInit(): void {
    void this.cargar();
    void this.cargarUsuarios();
  }

  protected buscar(): void {
    const { desde, hasta } = this.form.getRawValue();
    this.fechasInvalidas.set(!!desde && !!hasta && isAfter(desde, hasta));
    if (this.fechasInvalidas()) return;
    this.pagina.set(1);
    void this.cargar();
  }

  /** «Hoy» y «Este mes»: ponen el rango y consultan. */
  private atajo(rango: RangoDeFechas): void {
    this.form.patchValue({
      desde: deIso(rango.desde),
      hasta: deIso(rango.hasta),
    });
    this.buscar();
  }

  protected hoy(): void {
    this.atajo(rangoDeHoy());
  }

  protected esteMes(): void {
    this.atajo(rangoDelMes());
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
      !!(v.desde || v.hasta || v.idUsuario || v.tipo || v.incluirAnulados),
    );
    this.cargando.set(true);
    try {
      const pagina = await firstValueFrom(
        this.servicio.listar({
          desde: aIso(v.desde),
          hasta: aIso(v.hasta),
          idUsuario: v.idUsuario ?? undefined,
          tipo: v.tipo ?? undefined,
          incluirAnulados: v.incluirAnulados || undefined,
          pagina: this.pagina(),
          tamano: this.tamano,
        }),
      );
      this.ventas.set(pagina.items);
      this.total.set(pagina.total);
      this.resumen.set(pagina.resumen);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron cargar las ventas');
    } finally {
      this.cargando.set(false);
    }
  }

  /** Solo con `usuarios.ver`: sin él no se pide nada que dé 403. Incluye a los dados de baja (vendieron antes). */
  private async cargarUsuarios(): Promise<void> {
    if (!this.session.puedeVer(MODULOS.USUARIOS)) return;
    try {
      this.usuarios.set(
        await firstValueFrom(this.usuariosServicio.listar('TODOS')),
      );
    } catch {
      this.usuarios.set([]);
    }
  }
}

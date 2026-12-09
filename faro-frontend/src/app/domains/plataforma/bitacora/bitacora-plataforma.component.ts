import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { format, isAfter, isValid, parseISO } from 'date-fns';
import { firstValueFrom } from 'rxjs';

import { TAMANO_PAGINA } from '@models/http/pagina.model';
import { AvisoService } from '@services/sistema/aviso.service';
import { FormatoFechaPipe } from '@shared/pipes/formato-fecha.pipe';
import { paresDeDetalle } from '../../bitacora/utils/detalle.util';
import { etiquetaDeEvento } from '../../bitacora/utils/etiquetas-eventos';
import { RegistroBitacoraPlataforma } from '../models/plataforma.model';
import { PlataformaService } from '../services/plataforma.service';
import { EVENTOS_PLATAFORMA } from '../utils/eventos-plataforma';

const aIso = (fecha: Date | null): string | null =>
  fecha && isValid(fecha) ? format(fecha, 'yyyy-MM-dd') : null;
const deIso = (texto: string | null): Date | null => {
  if (!texto) return null;
  const fecha = parseISO(texto);
  return isValid(fecha) ? fecha : null;
};
const entero = (texto: string | null): number | null => {
  const n = Number(texto);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * Bitácora de plataforma (V12, `/plataforma/bitacora`, módulo `bitacora_plataforma`): lo que pasa sin
 * negocio y las acciones del admin, de lo más reciente a lo más antiguo. El filtro de negocio llega
 * por la URL (enlace desde la lista de negocios) y se quita con su chip.
 */
@Component({
  selector: 'app-bitacora-plataforma',
  imports: [
    FormatoFechaPipe,
    MatButtonModule,
    MatChipsModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatSelectModule,
    MatTableModule,
    ReactiveFormsModule,
  ],
  templateUrl: './bitacora-plataforma.component.html',
  styleUrl: './bitacora-plataforma.component.scss',
})
export class BitacoraPlataformaComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly plataforma = inject(PlataformaService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly columnas = [
    'fecha',
    'usuario',
    'evento',
    'negocio',
    'ip',
    'detalle',
  ];
  protected readonly tamano = TAMANO_PAGINA;
  protected readonly registros = signal<RegistroBitacoraPlataforma[]>([]);
  protected readonly total = signal(0);
  protected readonly pagina = signal(1);
  protected readonly cargando = signal(false);
  protected readonly expandido = signal<number | null>(null);
  protected readonly idNegocio = signal<number | null>(null);
  protected readonly nombreNegocio = signal<string | null>(null);
  protected readonly fechasInvalidas = signal(false);
  /** Solo la respuesta del último pedido se pinta. */
  private pedido = 0;

  protected readonly opcionesEvento = EVENTOS_PLATAFORMA.map((codigo) => ({
    codigo,
    etiqueta: etiquetaDeEvento(codigo),
  })).sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es'));

  protected readonly form = inject(FormBuilder).group({
    evento: [null as string | null],
    desde: [null as Date | null],
    hasta: [null as Date | null],
  });

  protected readonly etiqueta = etiquetaDeEvento;
  protected readonly pares = paresDeDetalle;

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap;
    this.form.patchValue({
      evento: q.get('evento'),
      desde: deIso(q.get('desde')),
      hasta: deIso(q.get('hasta')),
    });
    this.idNegocio.set(entero(q.get('idNegocio')));
    this.pagina.set(entero(q.get('pagina')) ?? 1);
    void this.consultar();
  }

  protected buscar(): void {
    this.pagina.set(1);
    void this.consultar();
  }

  protected limpiar(): void {
    this.form.reset();
    this.idNegocio.set(null);
    this.buscar();
  }

  protected quitarNegocio(): void {
    this.idNegocio.set(null);
    this.buscar();
  }

  protected cambiarPagina(evento: PageEvent): void {
    this.pagina.set(evento.pageIndex + 1);
    void this.consultar();
  }

  protected alternarDetalle(registro: RegistroBitacoraPlataforma): void {
    this.expandido.set(this.expandido() === registro.id ? null : registro.id);
  }

  private async consultar(): Promise<void> {
    const v = this.form.getRawValue();
    this.fechasInvalidas.set(
      !!v.desde && !!v.hasta && isAfter(v.desde, v.hasta),
    );
    if (this.fechasInvalidas()) return;
    const filtro = {
      evento: v.evento,
      idNegocio: this.idNegocio(),
      desde: aIso(v.desde),
      hasta: aIso(v.hasta),
    };
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        ...filtro,
        pagina: this.pagina() > 1 ? this.pagina() : null,
      },
    });
    const pedido = ++this.pedido;
    this.cargando.set(true);
    this.expandido.set(null);
    try {
      const pagina = await firstValueFrom(
        this.plataforma.bitacora({
          ...filtro,
          pagina: this.pagina(),
          tamano: TAMANO_PAGINA,
        }),
      );
      if (pedido !== this.pedido) return;
      this.registros.set(pagina.items);
      this.total.set(pagina.total);
      // El chip muestra el nombre que traen las filas; sin filas, el número.
      this.nombreNegocio.set(
        filtro.idNegocio ? (pagina.items[0]?.negocio ?? null) : null,
      );
    } catch (error) {
      if (pedido === this.pedido) {
        this.aviso.errorApi(error, 'No se pudo consultar la bitácora');
      }
    } finally {
      if (pedido === this.pedido) this.cargando.set(false);
    }
  }
}

import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { firstValueFrom } from 'rxjs';

import { TAMANO_PAGINA } from '@models/http/pagina.model';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MODULOS } from '@shared/constants/modulos';
import { FormatoFechaPipe } from '@shared/pipes/formato-fecha.pipe';
import {
  AccionNegocio,
  AccionNegocioData,
  AccionNegocioDialogComponent,
} from '../accion-negocio/accion-negocio-dialog.component';
import { EstadoNegocio, NegocioAdmin } from '../models/plataforma.model';
import { PlataformaService } from '../services/plataforma.service';

const ESTADOS: readonly EstadoNegocio[] = ['ACTIVO', 'SUSPENDIDO'];

/**
 * Negocios de la plataforma (V12, `/plataforma/negocios`, módulo `negocios`): solo datos de cuenta.
 * Cada fila ofrece las acciones que le aplican (el backend decide igual) y se expande con el resto
 * de los datos. Filtros y página van en la URL.
 */
@Component({
  selector: 'app-negocios',
  imports: [
    FormatoFechaPipe,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatTableModule,
    MatTooltipModule,
    RouterLink,
  ],
  templateUrl: './negocios.component.html',
  styleUrl: './negocios.component.scss',
})
export class NegociosComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly dialog = inject(MatDialog);
  private readonly plataforma = inject(PlataformaService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  protected readonly columnas = [
    'negocio',
    'estado',
    'regimen',
    'usuarios',
    'dueno',
    'acciones',
  ];
  protected readonly tamano = TAMANO_PAGINA;
  protected readonly negocios = signal<NegocioAdmin[]>([]);
  protected readonly total = signal(0);
  protected readonly pagina = signal(1);
  protected readonly estado = signal<EstadoNegocio | null>(null);
  protected readonly busqueda = signal('');
  protected readonly cargando = signal(false);
  protected readonly expandido = signal<number | null>(null);
  /** Solo la respuesta del último pedido se pinta. */
  private pedido = 0;

  protected readonly puedeEditar = computed(() =>
    this.session.puedeEditar(MODULOS.NEGOCIOS),
  );
  protected readonly puedeVerBitacora = computed(() =>
    this.session.puedeVer(MODULOS.BITACORA_PLATAFORMA),
  );

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap;
    this.estado.set(ESTADOS.find((e) => e === q.get('estado')) ?? null);
    this.busqueda.set(q.get('q') ?? '');
    const pagina = Number(q.get('pagina'));
    this.pagina.set(Number.isInteger(pagina) && pagina > 0 ? pagina : 1);
    void this.cargar();
  }

  protected buscar(texto: string): void {
    this.busqueda.set(texto.trim());
    this.pagina.set(1);
    void this.cargar();
  }

  protected cambiarEstado(estado: EstadoNegocio | null): void {
    this.estado.set(estado);
    this.pagina.set(1);
    void this.cargar();
  }

  protected cambiarPagina(evento: PageEvent): void {
    this.pagina.set(evento.pageIndex + 1);
    void this.cargar();
  }

  protected alternarDetalle(negocio: NegocioAdmin): void {
    this.expandido.set(
      this.expandido() === negocio.idNegocio ? null : negocio.idNegocio,
    );
  }

  protected actuar(accion: AccionNegocio, negocio: NegocioAdmin): void {
    this.dialog
      .open<AccionNegocioDialogComponent, AccionNegocioData, boolean>(
        AccionNegocioDialogComponent,
        {
          data: { accion, negocio },
          width: 'min(520px, 94vw)',
          disableClose: true,
          // La clave temporal llega una sola vez: «atrás» no debe llevársela.
          closeOnNavigation: false,
        },
      )
      .afterClosed()
      .subscribe((intentado) => {
        if (intentado) void this.cargar();
      });
  }

  protected async cargar(): Promise<void> {
    const pedido = ++this.pedido;
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        estado: this.estado(),
        q: this.busqueda() || null,
        pagina: this.pagina() > 1 ? this.pagina() : null,
      },
    });
    this.cargando.set(true);
    try {
      const pagina = await firstValueFrom(
        this.plataforma.negocios({
          estado: this.estado(),
          q: this.busqueda(),
          pagina: this.pagina(),
          tamano: TAMANO_PAGINA,
        }),
      );
      if (pedido !== this.pedido) return;
      // La acción pudo sacar del filtro la única fila de la última página.
      if (!pagina.items.length && pagina.total && this.pagina() > 1) {
        this.pagina.set(Math.ceil(pagina.total / TAMANO_PAGINA));
        await this.cargar();
        return;
      }
      this.negocios.set(pagina.items);
      this.total.set(pagina.total);
    } catch (error) {
      if (pedido === this.pedido) {
        this.aviso.errorApi(error, 'No se pudieron cargar los negocios');
      }
    } finally {
      if (pedido === this.pedido) this.cargando.set(false);
    }
  }
}

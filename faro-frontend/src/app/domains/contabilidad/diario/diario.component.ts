import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';

import { TAMANO_PAGINA } from '@models/http/pagina.model';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { SelectorMesComponent } from '@shared/components/selector-mes/selector-mes.component';
import { MODULOS } from '@shared/constants/modulos';
import { FormatoFechaPipe } from '@shared/pipes/formato-fecha.pipe';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { mesActualEnLaPaz } from '@shared/utils/mes.util';
import { NegocioService } from '../../negocio/services/negocio.service';
import {
  AsientoDelDiario,
  Diario,
  DocumentoDelAsiento,
  TipoAsiento,
} from '../models/contabilidad.model';
import { ContabilidadService } from '../services/contabilidad.service';
import {
  etiquetaDeDocumentoContable,
  moduloDeDocumentoContable,
  nombreDeTipoAsiento,
  rutaDeDocumentoContable,
  TIPOS_ASIENTO,
  ultimaPagina,
} from '../utils/contabilidad.util';

const mesDeHoy = (): string => {
  const { anio, mes } = mesActualEnLaPaz();
  return `${anio}-${String(mes).padStart(2, '0')}`;
};
const esMes = (t: string | null): t is string => !!t && /^\d{4}-\d{2}$/.test(t);
const esTipo = (t: string | null): t is TipoAsiento =>
  TIPOS_ASIENTO.some((x) => x.codigo === t);

/**
 * Libro diario (V8, `/contabilidad/diario`, módulo `libro_diario`): los asientos de un mes en orden ascendente
 * `(fecha, número)`, paginados **por asiento**, con sus líneas (cuenta, producto auxiliar, debe y haber). Lo más
 * reciente queda en la **última página**: «Ir a lo más reciente» (A1) la calcula con el `total` ya conocido. El mes,
 * el tipo y la página van en la URL para poder recargar o enlazar una consulta. El mes tiene como piso el inicio del
 * negocio solo si el rol puede verlo (`negocio.ver`); el 400 del backend explica el resto. Un documento se enlaza
 * solo si el rol puede ver su módulo.
 */
@Component({
  selector: 'app-diario',
  imports: [
    FormatoFechaPipe,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatPaginatorModule,
    MatSelectModule,
    MonedaPipe,
    RouterLink,
    SelectorMesComponent,
  ],
  templateUrl: './diario.component.html',
  styleUrl: './diario.component.scss',
})
export class DiarioComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly negocio = inject(NegocioService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly servicio = inject(ContabilidadService);
  private readonly session = inject(SessionService);

  protected readonly tamano = TAMANO_PAGINA;
  protected readonly mes = signal(mesDeHoy());
  protected readonly tipo = signal<TipoAsiento | null>(null);
  protected readonly pagina = signal(1);
  protected readonly diario = signal<Diario | null>(null);
  protected readonly cargando = signal(false);
  /** El mes de inicio del negocio (`AAAA-MM-DD`), solo con `negocio.ver`. */
  protected readonly inicio = signal<string | null>(null);

  protected readonly asientos = computed<AsientoDelDiario[]>(
    () => this.diario()?.items ?? [],
  );
  protected readonly ultima = computed(() =>
    ultimaPagina(this.diario()?.total ?? 0, this.tamano),
  );
  protected readonly puedeVerMayor = computed(() =>
    this.session.puedeVer(MODULOS.LIBRO_MAYOR),
  );

  protected readonly tipos = TIPOS_ASIENTO;
  protected readonly nombreTipo = nombreDeTipoAsiento;
  protected readonly etiquetaDocumento = etiquetaDeDocumentoContable;
  protected readonly rutaDocumento = rutaDeDocumentoContable;

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap;
    const mes = q.get('mes');
    if (esMes(mes)) this.mes.set(mes);
    const tipo = q.get('tipo');
    if (esTipo(tipo)) this.tipo.set(tipo);
    const pagina = Number(q.get('pagina'));
    if (Number.isInteger(pagina) && pagina > 0) this.pagina.set(pagina);
    void this.cargarInicio();
    void this.consultar();
  }

  protected cambiarMes(mes: string | null): void {
    if (!mes || mes === this.mes()) return;
    this.mes.set(mes);
    this.pagina.set(1);
    void this.consultar();
  }

  protected cambiarTipo(tipo: TipoAsiento | null): void {
    this.tipo.set(tipo);
    this.pagina.set(1);
    void this.consultar();
  }

  protected cambiarPagina(evento: PageEvent): void {
    this.pagina.set(evento.pageIndex + 1);
    void this.consultar();
  }

  /** A1: la última página sale del `total` de la respuesta anterior; la única consulta es la de esa página. */
  protected irAlFinal(): void {
    this.pagina.set(this.ultima());
    void this.consultar();
  }

  /** El documento se abre solo si el rol puede ver su módulo; si no, queda como texto. */
  protected puedeAbrir(d: DocumentoDelAsiento): boolean {
    return this.session.puedeVer(moduloDeDocumentoContable(d.tipo));
  }

  private async consultar(): Promise<void> {
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        mes: this.mes(),
        tipo: this.tipo(),
        pagina: this.pagina() > 1 ? this.pagina() : null,
      },
    });
    this.cargando.set(true);
    try {
      this.diario.set(
        await firstValueFrom(
          this.servicio.diario({
            mes: this.mes(),
            tipo: this.tipo() ?? undefined,
            pagina: this.pagina(),
            tamano: this.tamano,
          }),
        ),
      );
    } catch (error) {
      // 400: un mes futuro o anterior al inicio del negocio; el texto es el del backend.
      this.aviso.errorApi(error, 'No se pudo cargar el libro diario');
    } finally {
      this.cargando.set(false);
    }
  }

  /** Solo con `negocio.ver`: sin él el piso del selector son 24 meses atrás y no se pide nada que dé 403. */
  private async cargarInicio(): Promise<void> {
    if (!this.session.puedeVer(MODULOS.NEGOCIO)) return;
    try {
      this.inicio.set(
        (await firstValueFrom(this.negocio.obtener())).fechaInicio,
      );
    } catch {
      this.inicio.set(null);
    }
  }
}

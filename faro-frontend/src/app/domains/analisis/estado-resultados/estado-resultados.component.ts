import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';
import { firstValueFrom } from 'rxjs';

import { ACCION } from '@shared/constants/accion';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { SelectorMesComponent } from '@shared/components/selector-mes/selector-mes.component';
import { MODULOS } from '@shared/constants/modulos';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { mesActualEnLaPaz } from '@shared/utils/mes.util';
import { claseDeSigno } from '../../contabilidad/utils/contabilidad.util';
import { CriterioProrrateo } from '../../negocio/models/negocio.model';
import { NegocioService } from '../../negocio/services/negocio.service';
import { OPCIONES_PRORRATEO } from '../../negocio/utils/etiquetas';
import {
  EstadoResultados,
  ResultadoDeUtilidad,
} from '../models/analisis.model';
import { AnalisisService } from '../services/analisis.service';
import {
  cantidadCorta,
  estadoLegible,
  filtrarProductos,
  hablaDelProrrateo,
  lineasDeProductos,
  NOMBRES_ORDEN,
  OrdenProductos,
  ordenarProductos,
  porcentajeLegible,
  resultadoLegible,
} from '../utils/analisis.util';

const mesDeHoy = (): string => {
  const { anio, mes } = mesActualEnLaPaz();
  return `${anio}-${String(mes).padStart(2, '0')}`;
};
const esMes = (t: string | null): t is string => !!t && /^\d{4}-\d{2}$/.test(t);

/**
 * Estado de resultados (V10, `/analisis/estado-resultados`, módulo `estado_resultados`; decisiones 220 a 223): los
 * totales del mes y, en dos pestañas, **por línea** y **por producto**. Un mes cerrado muestra su foto; uno abierto,
 * una **vista preliminar** calculada en vivo, con los avisos del backend (textos sin montos). Sin `ver_costos` el
 * backend omite lo que revela el costo y aquí no se pinta (decisión 222): las columnas y tarjetas dependen de lo que
 * llega, y «Gana» o «Pierde» se conserva. La tabla de productos se busca, se filtra por línea y se ordena en el cliente
 * (el backend trae el mes entero); el orden compara montos escalados, sin aritmética. El mes va en la URL.
 */
@Component({
  selector: 'app-estado-resultados',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
    MatTabsModule,
    MonedaPipe,
    RouterLink,
    SelectorMesComponent,
  ],
  templateUrl: './estado-resultados.component.html',
  styleUrl: './estado-resultados.component.scss',
})
export class EstadoResultadosComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly negocio = inject(NegocioService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly servicio = inject(AnalisisService);
  private readonly session = inject(SessionService);

  protected readonly mes = signal(mesDeHoy());
  protected readonly datos = signal<EstadoResultados | null>(null);
  protected readonly cargando = signal(false);
  /** El mes de inicio del negocio (`AAAA-MM-DD`), solo con `negocio.ver`. */
  protected readonly inicio = signal<string | null>(null);
  protected readonly q = signal('');
  protected readonly idLinea = signal<number | null>(null);
  protected readonly orden = signal<OrdenProductos>('VENTA');
  /** La pestaña abierta: 0 «Por línea» y 1 «Por producto». */
  protected readonly pestana = signal(0);

  /** Lo que revela el costo llega solo con `ver_costos`: se mira lo que llega, no el permiso. */
  protected readonly hayCostos = computed(
    () => this.datos()?.totales.margenContribucion !== undefined,
  );
  protected readonly hayUtilidad = computed(() => {
    const d = this.datos();
    return (
      !!d &&
      (d.totales.utilidadNeta !== undefined ||
        d.productos.some((p) => p.utilidadNeta !== undefined))
    );
  });
  /** «Mayor» y «menor utilidad» solo se ofrecen si la utilidad llega en las filas. */
  protected readonly ordenes = computed(() =>
    (Object.keys(NOMBRES_ORDEN) as OrdenProductos[]).filter(
      (o) =>
        this.hayUtilidad() ||
        (o !== 'UTILIDAD_MAYOR' && o !== 'UTILIDAD_MENOR'),
    ),
  );
  protected readonly ordenEfectivo = computed<OrdenProductos>(() =>
    this.ordenes().includes(this.orden()) ? this.orden() : 'VENTA',
  );
  protected readonly lineasFiltro = computed(() =>
    lineasDeProductos(this.datos()?.productos ?? []),
  );
  protected readonly filasProductos = computed(() =>
    ordenarProductos(
      filtrarProductos(this.datos()?.productos ?? [], this.q(), this.idLinea()),
      this.ordenEfectivo(),
    ),
  );
  protected readonly columnasProductos = computed(() => [
    'producto',
    'unidades',
    'venta',
    ...(this.hayCostos() ? ['costo', 'perdida', 'margen', 'porcentaje'] : []),
    'gasto',
    ...(this.hayCostos() ? ['utilidad'] : []),
    'resultado',
  ]);
  protected readonly columnasLineas = computed(() => [
    'linea',
    'productos',
    'unidades',
    'venta',
    ...(this.hayCostos() ? ['costo', 'perdida', 'margen', 'porcentaje'] : []),
    'gasto',
    ...(this.hayCostos() ? ['utilidad'] : []),
    'resultado',
  ]);

  protected readonly puedeVerRanking = computed(() =>
    this.session.puedeVer(MODULOS.RANKING),
  );
  protected readonly puedeVerCuadre = computed(() =>
    this.session.puedeVer(MODULOS.CUADRE),
  );
  protected readonly puedeVerNegocio = computed(() =>
    this.session.puedeVer(MODULOS.NEGOCIO),
  );
  /** En una vista preliminar, quien puede cerrar el mes tiene a mano «Cierre mensual». */
  protected readonly puedeCerrar = computed(
    () =>
      this.session.puedeVer(MODULOS.CIERRE_MENSUAL) &&
      this.session.tieneOpcionModuloSistema(
        MODULOS.CIERRE_MENSUAL,
        ACCION.CERRAR,
      ),
  );
  protected readonly avisoProrrateo = computed(() =>
    hablaDelProrrateo(this.datos()?.avisos ?? []),
  );

  protected readonly estado = estadoLegible;
  protected readonly resultado = resultadoLegible;
  protected readonly nombresOrden = NOMBRES_ORDEN;
  protected readonly claseSigno = claseDeSigno;
  protected readonly unidades = cantidadCorta;
  protected readonly porcentaje = porcentajeLegible;

  ngOnInit(): void {
    const mes = this.route.snapshot.queryParamMap.get('mes');
    if (esMes(mes)) this.mes.set(mes);
    void this.cargarInicio();
    void this.consultar();
  }

  protected cambiarMes(mes: string | null): void {
    if (!mes || mes === this.mes()) return;
    this.mes.set(mes);
    // Otro mes tiene otros productos y otras líneas: los filtros no se arrastran.
    this.q.set('');
    this.idLinea.set(null);
    void this.consultar();
  }

  protected buscar(texto: string): void {
    this.q.set(texto);
  }

  protected criterio(c: CriterioProrrateo): string {
    return OPCIONES_PRORRATEO.find((o) => o.codigo === c)?.nombre ?? c;
  }

  /** Gana en púrpura y pierde en naranja; el neutro, sin color. Siempre con su ícono y su texto. */
  protected claseResultado(r: ResultadoDeUtilidad): string {
    return r === 'GANA' ? 'ganancia' : r === 'PIERDE' ? 'perdida' : '';
  }

  private async consultar(): Promise<void> {
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: { mes: this.mes() },
    });
    this.cargando.set(true);
    try {
      this.datos.set(
        await firstValueFrom(this.servicio.estadoResultados(this.mes())),
      );
    } catch (error) {
      // 400: un mes futuro o anterior al inicio del negocio; el texto es el del backend.
      this.datos.set(null);
      this.aviso.errorApi(error, 'No se pudo cargar el estado de resultados');
    } finally {
      this.cargando.set(false);
    }
  }

  /** Solo con `negocio.ver`: sin él el piso del selector son 24 meses atrás y no se pide nada que dé 403. */
  private async cargarInicio(): Promise<void> {
    if (!this.puedeVerNegocio()) return;
    try {
      this.inicio.set(
        (await firstValueFrom(this.negocio.obtener())).fechaInicio,
      );
    } catch {
      this.inicio.set(null);
    }
  }
}

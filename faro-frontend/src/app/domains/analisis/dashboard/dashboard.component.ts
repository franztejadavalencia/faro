import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  OnInit,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import type { ChartConfiguration } from 'chart.js';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { SelectorMesComponent } from '@shared/components/selector-mes/selector-mes.component';
import { MODULOS } from '@shared/constants/modulos';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { mesActualEnLaPaz } from '@shared/utils/mes.util';
import { claseDeSigno } from '../../contabilidad/utils/contabilidad.util';
import { NegocioService } from '../../negocio/services/negocio.service';
import { Dashboard, MesDelDashboard } from '../models/analisis.model';
import { AnalisisService } from '../services/analisis.service';
import { GraficosService, GraficoVivo } from '../services/graficos.service';
import {
  cambiosDeRegimen,
  conTransparencia,
  etiquetaCorta,
  hayDatos,
  MESES_POR_DEFECTO,
  OPCIONES_MESES,
  pluginMarcaDeRegimen,
  valoresDeGrafico,
  variacionLegible,
} from '../utils/dashboard.util';
import { estadoLegible } from '../utils/analisis.util';

const mesDeHoy = (): string => {
  const { anio, mes } = mesActualEnLaPaz();
  return `${anio}-${String(mes).padStart(2, '0')}`;
};
const esMes = (t: string | null): t is string => !!t && /^\d{4}-\d{2}$/.test(t);

/**
 * Dashboard (V11, `/dashboard`, módulo `dashboard`; decisiones 224 a 228): este mes contra el anterior y la evolución
 * mensual de la venta neta, el margen de contribución y el resultado del negocio, con la marca del mes en que cambió
 * el régimen. Dos gráficos de chart.js más una tabla equivalente (el canvas no es accesible y las cifras salen del
 * string de la API con `moneda`; el `number` solo entra en los datos del gráfico, decisión 41). Lo que revela el costo
 * se pinta solo si llega (decisión 222). Los colores salen de los tokens `--faro-*`. Hasta qué mes y cuántos van en
 * la URL; una respuesta vieja no pisa a la nueva.
 */
@Component({
  selector: 'app-dashboard',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    MatTableModule,
    NgTemplateOutlet,
    MonedaPipe,
    RouterLink,
    SelectorMesComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly graficos = inject(GraficosService);
  private readonly negocio = inject(NegocioService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly servicio = inject(AnalisisService);
  private readonly session = inject(SessionService);
  private solicitud = 0;
  private vivos: GraficoVivo[] = [];

  private readonly lienzoVentas =
    viewChild<ElementRef<HTMLCanvasElement>>('lienzoVentas');
  private readonly lienzoMargen =
    viewChild<ElementRef<HTMLCanvasElement>>('lienzoMargen');

  protected readonly opcionesMeses = OPCIONES_MESES;
  protected readonly hasta = signal(mesDeHoy());
  protected readonly cantidad = signal<number>(MESES_POR_DEFECTO);
  protected readonly datos = signal<Dashboard | null>(null);
  protected readonly cargando = signal(false);
  /** El mes de inicio del negocio (`AAAA-MM-DD`), solo con `negocio.ver`. */
  protected readonly inicio = signal<string | null>(null);

  protected readonly meses = computed<MesDelDashboard[]>(
    () => this.datos()?.meses ?? [],
  );
  protected readonly ultimo = computed<MesDelDashboard | null>(
    () => this.meses().at(-1) ?? null,
  );
  protected readonly hayMargen = computed(() =>
    hayDatos(this.meses(), 'margenContribucion'),
  );
  protected readonly hayResultado = computed(() =>
    hayDatos(this.meses(), 'resultadoNegocio'),
  );
  protected readonly avisos = computed(() => [
    ...new Set(this.meses().flatMap((m) => m.avisos)),
  ]);
  protected readonly columnas = computed(() => [
    'mes',
    'estado',
    'regimen',
    'venta',
    ...(this.hayMargen() ? ['margen'] : []),
    'gasto',
    ...(this.hayResultado() ? ['resultado'] : []),
    'enlaces',
  ]);
  protected readonly resumenVentas = computed(() =>
    this.meses()
      .map(
        (m) => `${etiquetaCorta(m.mes)}: ${this.moneda.transform(m.ventaNeta)}`,
      )
      .join('; '),
  );
  protected readonly resumenMargen = computed(() =>
    this.meses()
      .map(
        (m) =>
          `${etiquetaCorta(m.mes)}: margen ${this.moneda.transform(m.margenContribucion, true)}, resultado ${this.moneda.transform(m.resultadoNegocio, true)}`,
      )
      .join('; '),
  );
  protected readonly puedeVerEstado = computed(() =>
    this.session.puedeVer(MODULOS.ESTADO_RESULTADOS),
  );
  protected readonly puedeVerRanking = computed(() =>
    this.session.puedeVer(MODULOS.RANKING),
  );
  protected readonly puedeVerNegocio = computed(() =>
    this.session.puedeVer(MODULOS.NEGOCIO),
  );

  protected readonly moneda = new MonedaPipe();
  protected readonly estado = estadoLegible;
  protected readonly etiqueta = etiquetaCorta;
  protected readonly variacion = variacionLegible;
  protected readonly claseSigno = claseDeSigno;

  constructor() {
    // Se dibuja cuando hay datos y los dos lienzos existen; se destruye lo anterior antes de volver a dibujar.
    effect(() => {
      const d = this.datos();
      const ventas = this.lienzoVentas()?.nativeElement;
      const margen = this.lienzoMargen()?.nativeElement;
      untracked(() => this.dibujar(d, ventas, margen));
    });
    inject(DestroyRef).onDestroy(() => this.destruir());
  }

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap;
    const hasta = q.get('hasta');
    if (esMes(hasta)) this.hasta.set(hasta);
    const meses = Number(q.get('meses'));
    if ((OPCIONES_MESES as readonly number[]).includes(meses)) {
      this.cantidad.set(meses);
    }
    void this.cargarInicio();
    void this.consultar();
  }

  protected cambiarHasta(mes: string | null): void {
    if (!mes || mes === this.hasta()) return;
    this.hasta.set(mes);
    void this.consultar();
  }

  protected cambiarCantidad(n: number): void {
    this.cantidad.set(n);
    void this.consultar();
  }

  private async consultar(): Promise<void> {
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        hasta: this.hasta(),
        meses: this.cantidad() === MESES_POR_DEFECTO ? null : this.cantidad(),
      },
    });
    const numero = ++this.solicitud;
    this.cargando.set(true);
    try {
      const d = await firstValueFrom(
        this.servicio.dashboard(this.hasta(), this.cantidad()),
      );
      if (numero === this.solicitud) this.datos.set(d);
    } catch (error) {
      if (numero !== this.solicitud) return;
      // 400: un mes futuro o anterior al inicio del negocio; el texto es el del backend.
      this.datos.set(null);
      this.aviso.errorApi(error, 'No se pudo cargar el dashboard');
    } finally {
      if (numero === this.solicitud) this.cargando.set(false);
    }
  }

  private destruir(): void {
    for (const g of this.vivos) g.destroy();
    this.vivos = [];
  }

  private dibujar(
    d: Dashboard | null,
    ventas: HTMLCanvasElement | undefined,
    margen: HTMLCanvasElement | undefined,
  ): void {
    this.destruir();
    if (!d || d.meses.length === 0) return;
    const color = (token: string): string =>
      getComputedStyle(document.documentElement).getPropertyValue(token).trim();
    const azul = color('--faro-azul');
    const primario = color('--faro-primario');
    const turquesa = color('--faro-turquesa');
    const perdida = color('--faro-perdida');
    const cambios = cambiosDeRegimen(d.meses);
    const marca = pluginMarcaDeRegimen(cambios, turquesa);
    const plugins = marca ? [marca] : [];
    const etiquetas = d.meses.map((m) => etiquetaCorta(m.mes));
    const titulo = (items: { dataIndex: number }[]): string => {
      const m = d.meses[items[0].dataIndex];
      return `${etiquetaCorta(m.mes)} · ${estadoLegible(m.estado).texto}`;
    };
    // Los ejes no muestran números: las cifras salen del string de la API en el tooltip y en la tabla (decisión 41).
    const escalas = {
      x: { grid: { display: false } },
      y: {
        beginAtZero: true,
        ticks: { display: false },
        border: { display: false },
      },
    };

    if (ventas) {
      const config: ChartConfiguration<'bar'> = {
        type: 'bar',
        data: {
          labels: etiquetas,
          datasets: [
            {
              label: 'Venta neta',
              data: valoresDeGrafico(d.meses, 'ventaNeta') as number[],
              backgroundColor: d.meses.map((m) =>
                m.estado === 'PRELIMINAR' ? conTransparencia(azul) : azul,
              ),
              borderColor: azul,
              borderWidth: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: escalas,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                title: titulo,
                label: (c) =>
                  `Venta neta: ${this.moneda.transform(d.meses[c.dataIndex].ventaNeta)}`,
              },
            },
          },
        },
        plugins,
      };
      this.vivos.push(this.graficos.crear(ventas, config));
    }

    if (margen && this.hayMargen() && this.hayResultado()) {
      const signoPerdida = (campo: 'margenContribucion' | 'resultadoNegocio') =>
        d.meses.map((m) => (m[campo]?.startsWith('-') ? perdida : undefined));
      const config: ChartConfiguration<'line'> = {
        type: 'line',
        data: {
          labels: etiquetas,
          datasets: [
            {
              label: 'Margen de contribución',
              data: valoresDeGrafico(d.meses, 'margenContribucion'),
              borderColor: primario,
              backgroundColor: primario,
              pointBackgroundColor: signoPerdida('margenContribucion').map(
                (c) => c ?? primario,
              ),
              tension: 0,
            },
            {
              label: 'Resultado del negocio',
              data: valoresDeGrafico(d.meses, 'resultadoNegocio'),
              borderColor: turquesa,
              backgroundColor: turquesa,
              pointBackgroundColor: signoPerdida('resultadoNegocio').map(
                (c) => c ?? turquesa,
              ),
              borderDash: [4, 3],
              tension: 0,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            ...escalas,
            y: { ...escalas.y, beginAtZero: false },
          },
          plugins: {
            legend: { position: 'bottom' },
            tooltip: {
              callbacks: {
                title: titulo,
                label: (c) => {
                  const m = d.meses[c.dataIndex];
                  const campo =
                    c.datasetIndex === 0
                      ? m.margenContribucion
                      : m.resultadoNegocio;
                  return `${c.dataset.label}: ${this.moneda.transform(campo, true)}`;
                },
              },
            },
          },
        },
        plugins,
      };
      this.vivos.push(this.graficos.crear(margen, config));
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

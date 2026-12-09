import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { SelectorMesComponent } from '@shared/components/selector-mes/selector-mes.component';
import { MODULOS } from '@shared/constants/modulos';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { mesActualEnLaPaz } from '@shared/utils/mes.util';
import { claseDeSigno } from '../../contabilidad/utils/contabilidad.util';
import { NegocioService } from '../../negocio/services/negocio.service';
import {
  PosicionRanking,
  Ranking,
  RankingLinea,
  RankingProducto,
} from '../models/analisis.model';
import { AnalisisService } from '../services/analisis.service';
import { estadoLegible, hablaDelProrrateo } from '../utils/analisis.util';

/** Cuántos se muestran en cada lista; 5 es el valor del backend. */
export const LIMITES = [3, 5, 10, 20] as const;
const LIMITE_POR_DEFECTO = 5;

const mesDeHoy = (): string => {
  const { anio, mes } = mesActualEnLaPaz();
  return `${anio}-${String(mes).padStart(2, '0')}`;
};
const esMes = (t: string | null): t is string => !!t && /^\d{4}-\d{2}$/.test(t);

/** Una fila de una lista del ranking, lista para pintar. */
interface FilaRanking {
  posicion: number;
  nombre: string;
  detalle: string | null;
  base: PosicionRanking;
}

/**
 * Ranking (V10, `/analisis/ranking`, módulo `ranking`; decisión 222): los productos y las líneas que **más ganan** y
 * que **más pierden** del mes, con su posición. Un mes cerrado trae su foto; uno abierto, una vista preliminar con
 * sus avisos. Sin `ver_costos` el backend omite el margen y la utilidad (la lista conserva su orden) y aquí no se
 * pintan; se mira lo que llega, no el permiso. Mes y límite van en la URL.
 */
@Component({
  selector: 'app-ranking',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    MonedaPipe,
    NgTemplateOutlet,
    RouterLink,
    SelectorMesComponent,
  ],
  templateUrl: './ranking.component.html',
  styleUrl: './ranking.component.scss',
})
export class RankingComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly negocio = inject(NegocioService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly servicio = inject(AnalisisService);
  private readonly session = inject(SessionService);

  protected readonly limites = LIMITES;
  protected readonly mes = signal(mesDeHoy());
  protected readonly limite = signal<number>(LIMITE_POR_DEFECTO);
  protected readonly datos = signal<Ranking | null>(null);
  protected readonly cargando = signal(false);
  /** El mes de inicio del negocio (`AAAA-MM-DD`), solo con `negocio.ver`. */
  protected readonly inicio = signal<string | null>(null);

  /** El margen y la utilidad llegan solo con `ver_costos`: se mira lo que llega. */
  protected readonly hayCostos = computed(() => {
    const d = this.datos();
    if (!d) return false;
    const todas: PosicionRanking[] = [
      ...d.productos.gana,
      ...d.productos.pierde,
      ...d.lineas.gana,
      ...d.lineas.pierde,
    ];
    return todas.some((p) => p.utilidadNeta !== undefined);
  });
  protected readonly puedeVerEstado = computed(() =>
    this.session.puedeVer(MODULOS.ESTADO_RESULTADOS),
  );
  protected readonly puedeVerNegocio = computed(() =>
    this.session.puedeVer(MODULOS.NEGOCIO),
  );
  protected readonly avisoProrrateo = computed(() =>
    hablaDelProrrateo(this.datos()?.avisos ?? []),
  );

  protected readonly estado = estadoLegible;
  protected readonly claseSigno = claseDeSigno;

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap;
    const mes = q.get('mes');
    if (esMes(mes)) this.mes.set(mes);
    const limite = Number(q.get('limite'));
    if (LIMITES.includes(limite as (typeof LIMITES)[number])) {
      this.limite.set(limite);
    }
    void this.cargarInicio();
    void this.consultar();
  }

  protected cambiarMes(mes: string | null): void {
    if (!mes || mes === this.mes()) return;
    this.mes.set(mes);
    void this.consultar();
  }

  protected cambiarLimite(limite: number): void {
    this.limite.set(limite);
    void this.consultar();
  }

  protected deProductos(lista: RankingProducto[]): FilaRanking[] {
    return lista.map((p) => ({
      posicion: p.posicion,
      nombre: p.nombre,
      detalle: `${p.codigo} · ${p.linea}`,
      base: p,
    }));
  }

  protected deLineas(lista: RankingLinea[]): FilaRanking[] {
    return lista.map((l) => ({
      posicion: l.posicion,
      nombre: l.nombre,
      detalle: null,
      base: l,
    }));
  }

  private async consultar(): Promise<void> {
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        mes: this.mes(),
        limite: this.limite() === LIMITE_POR_DEFECTO ? null : this.limite(),
      },
    });
    this.cargando.set(true);
    try {
      this.datos.set(
        await firstValueFrom(this.servicio.ranking(this.mes(), this.limite())),
      );
    } catch (error) {
      // 400: un mes futuro o anterior al inicio del negocio; el texto es el del backend.
      this.datos.set(null);
      this.aviso.errorApi(error, 'No se pudo cargar el ranking');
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

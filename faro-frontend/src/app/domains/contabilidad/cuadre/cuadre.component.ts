import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { SelectorMesComponent } from '@shared/components/selector-mes/selector-mes.component';
import { MODULOS } from '@shared/constants/modulos';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { mesActualEnLaPaz } from '@shared/utils/mes.util';
import { NegocioService } from '../../negocio/services/negocio.service';
import { Cuadre } from '../models/contabilidad.model';
import { CuadreService } from '../services/cuadre.service';
import { claseDeSigno } from '../utils/contabilidad.util';

const mesDeHoy = (): string => {
  const { anio, mes } = mesActualEnLaPaz();
  return `${anio}-${String(mes).padStart(2, '0')}`;
};
const esMes = (t: string | null): t is string => !!t && /^\d{4}-\d{2}$/.test(t);

/**
 * Cuadre del mes (V8, `/contabilidad/cuadre`, módulo `cuadre`; decisiones 213 y spec §5.10): el veredicto «Cuadra» o
 * «No cuadra» y las **tres igualdades** entre los auxiliares por producto, las cuentas y el kardex, con las
 * diferencias de inventario por producto. G, el resultado contable y los valores por producto van en un panel
 * **cerrado** (V8, respuesta 5). Todo viene calculado del backend: el cliente no suma ni compara montos. Margen y
 * resultado van con signo, en púrpura si es ganancia y naranja si es pérdida. El mes va en la URL.
 */
@Component({
  selector: 'app-cuadre',
  imports: [
    MatExpansionModule,
    MatIconModule,
    MatTableModule,
    MonedaPipe,
    SelectorMesComponent,
  ],
  templateUrl: './cuadre.component.html',
  styleUrl: './cuadre.component.scss',
})
export class CuadreComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly negocio = inject(NegocioService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly servicio = inject(CuadreService);
  private readonly session = inject(SessionService);

  protected readonly mes = signal(mesDeHoy());
  protected readonly cuadre = signal<Cuadre | null>(null);
  protected readonly cargando = signal(false);
  /** El mes de inicio del negocio (`AAAA-MM-DD`), solo con `negocio.ver`. */
  protected readonly inicio = signal<string | null>(null);

  protected readonly hayDiferencias = computed(
    () => (this.cuadre()?.igualdades.inventario.diferencias.length ?? 0) > 0,
  );
  protected readonly columnasDiferencias = [
    'producto',
    'contable',
    'kardex',
    'diferencia',
  ];
  protected readonly columnasProductos = [
    'producto',
    'ventas',
    'it',
    'ventaNeta',
    'costoVenta',
    'perdidaInventario',
    'margen',
  ];

  protected readonly clase = claseDeSigno;

  ngOnInit(): void {
    const mes = this.route.snapshot.queryParamMap.get('mes');
    if (esMes(mes)) this.mes.set(mes);
    void this.cargarInicio();
    void this.consultar();
  }

  protected cambiarMes(mes: string | null): void {
    if (!mes || mes === this.mes()) return;
    this.mes.set(mes);
    void this.consultar();
  }

  private async consultar(): Promise<void> {
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: { mes: this.mes() },
    });
    this.cargando.set(true);
    try {
      this.cuadre.set(
        await firstValueFrom(this.servicio.consultar(this.mes())),
      );
    } catch (error) {
      // 400: un mes futuro o anterior al inicio del negocio; el texto es el del backend.
      this.cuadre.set(null);
      this.aviso.errorApi(error, 'No se pudo cargar el cuadre');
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

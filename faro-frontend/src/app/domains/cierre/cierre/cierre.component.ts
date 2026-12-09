import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { firstValueFrom } from 'rxjs';

import { leerErrorApi } from '@core/utils/aviso.util';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import {
  MotivoDialogComponent,
  MotivoDialogData,
} from '@shared/components/motivo-dialog/motivo-dialog.component';
import { ACCION } from '@shared/constants/accion';
import { MODULOS } from '@shared/constants/modulos';
import { FormatoFechaPipe } from '@shared/pipes/formato-fecha.pipe';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import {
  mesActualEnLaPaz,
  mesDeTexto,
  opcionDeMes,
} from '@shared/utils/mes.util';
import { CriterioProrrateo } from '../../negocio/models/negocio.model';
import { NegocioService } from '../../negocio/services/negocio.service';
import { OPCIONES_PRORRATEO } from '../../negocio/utils/etiquetas';
import { claseDeSigno } from '../../contabilidad/utils/contabilidad.util';
import {
  EstadoMes,
  MesDelCierre,
  ResumenDelCierre,
} from '../models/cierre.model';
import { CierreService } from '../services/cierre.service';
import {
  CerrarMesData,
  CerrarMesDialogComponent,
} from './cerrar-mes-dialog.component';

const MOTIVO_MAXIMO = 500;

/** Estado de un mes: texto e ícono (nunca solo color). */
const ESTADOS: Record<EstadoMes, { texto: string; icono: string }> = {
  ABIERTO: { texto: 'Abierto', icono: 'lock_open' },
  CERRADO: { texto: 'Cerrado', icono: 'lock' },
  SIN_MOVIMIENTOS: { texto: 'Sin movimientos', icono: 'event_busy' },
};

/** Un rechazo del backend que se deja visible en la pantalla, además del aviso. */
interface ErrorDelCierre {
  accion: 'cerrar' | 'reabrir';
  mes: string;
  etiqueta: string;
  mensajes: string[];
}

/**
 * Cierre mensual (V9, `/cierre`, módulo `cierre_mensual`; decisiones 39, 140, 175, 176 y 216 a 219): todos los meses
 * desde el inicio del negocio con su estado, «Cerrar» en el mes que toca y «Reabrir» en el último cerrado. El mes
 * va explícito (decisión 218): sin `claveEnvio`; basta con no repetir el envío mientras espera.
 *
 * **Sin respuesta (A1)**: si la llamada se corta o falla, el mes pudo cerrarse o reabrirse en el servidor y un
 * reintento daría 400 «ya está cerrado»: por eso, pase lo que pase, **la lista se vuelve a pedir** para ver el estado
 * real. El resumen del cierre solo se muestra si llegó. Cerrar y reabrir piden su permiso propio (`cerrar` y
 * `reabrir`); el criterio vigente y el enlace al cuadre, `negocio.ver` y `cuadre.ver`.
 */
@Component({
  selector: 'app-cierre',
  imports: [
    FormatoFechaPipe,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MonedaPipe,
    RouterLink,
  ],
  templateUrl: './cierre.component.html',
  styleUrl: './cierre.component.scss',
})
export class CierreComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly dialog = inject(MatDialog);
  private readonly negocio = inject(NegocioService);
  private readonly servicio = inject(CierreService);
  private readonly session = inject(SessionService);

  protected readonly meses = signal<MesDelCierre[]>([]);
  protected readonly cargando = signal(false);
  protected readonly enviando = signal(false);
  protected readonly resumen = signal<{
    mes: string;
    etiqueta: string;
    datos: ResumenDelCierre;
  } | null>(null);
  protected readonly error = signal<ErrorDelCierre | null>(null);

  /** Del más reciente al más antiguo. */
  protected readonly filas = computed(() =>
    [...this.meses()].sort((a, b) => b.mes.localeCompare(a.mes)),
  );
  protected readonly puedeCerrar = computed(() =>
    this.session.tieneOpcionModuloSistema(
      MODULOS.CIERRE_MENSUAL,
      ACCION.CERRAR,
    ),
  );
  protected readonly puedeReabrir = computed(() =>
    this.session.tieneOpcionModuloSistema(
      MODULOS.CIERRE_MENSUAL,
      ACCION.REABRIR,
    ),
  );
  protected readonly puedeVerCuadre = computed(() =>
    this.session.puedeVer(MODULOS.CUADRE),
  );
  protected readonly puedeVerEstado = computed(() =>
    this.session.puedeVer(MODULOS.ESTADO_RESULTADOS),
  );
  protected readonly puedeVerNegocio = computed(() =>
    this.session.puedeVer(MODULOS.NEGOCIO),
  );
  /** El 400 habla del prorrateo (porcentajes que no suman 100): se ofrece ir a «Mi negocio». */
  protected readonly hablaDelProrrateo = computed(() =>
    (this.error()?.mensajes ?? []).some((m) => /prorrateo|porcentaje/i.test(m)),
  );
  protected readonly columnas = [
    'mes',
    'estado',
    'cierre',
    'reapertura',
    'acciones',
  ];

  protected readonly claseSigno = claseDeSigno;
  private readonly mesActual = (() => {
    const { anio, mes } = mesActualEnLaPaz();
    return `${anio}-${String(mes).padStart(2, '0')}`;
  })();

  ngOnInit(): void {
    void this.cargar();
  }

  protected estado(m: MesDelCierre): { texto: string; icono: string } {
    return ESTADOS[m.estado];
  }

  protected etiqueta(mes: string): string {
    const m = mesDeTexto(mes);
    return m ? opcionDeMes(m).etiqueta : mes;
  }

  protected criterio(c: CriterioProrrateo): string {
    return OPCIONES_PRORRATEO.find((o) => o.codigo === c)?.nombre ?? c;
  }

  /** Por qué un mes abierto no se puede cerrar todavía (o `null` si sí o ya está cerrado). */
  protected motivoNoCerrable(m: MesDelCierre): string | null {
    if (m.cerrable || m.estado === 'CERRADO') return null;
    return m.mes >= this.mesActual
      ? 'Todavía no terminó'
      : 'Antes hay que cerrar los meses anteriores';
  }

  protected descartarResumen(): void {
    this.resumen.set(null);
  }

  protected async cerrar(m: MesDelCierre): Promise<void> {
    if (this.enviando()) return;
    const etiqueta = this.etiqueta(m.mes);
    const acepta = await firstValueFrom(
      this.dialog
        .open<CerrarMesDialogComponent, CerrarMesData, boolean>(
          CerrarMesDialogComponent,
          {
            data: {
              mes: m.mes,
              etiqueta,
              criterio: await this.criterioVigente(),
              puedeVerCuadre: this.puedeVerCuadre(),
            },
            width: 'min(520px, 94vw)',
            disableClose: true,
          },
        )
        .afterClosed(),
    );
    if (!acepta) return;
    this.enviando.set(true);
    this.error.set(null);
    this.resumen.set(null);
    try {
      const cierre = await firstValueFrom(this.servicio.cerrar(m.mes));
      if (cierre.resumen) {
        this.resumen.set({ mes: m.mes, etiqueta, datos: cierre.resumen });
      }
      this.aviso.exito(`${etiqueta} quedó cerrado.`);
    } catch (error) {
      this.alFallar(
        error,
        'cerrar',
        m.mes,
        etiqueta,
        'No se pudo cerrar el mes',
      );
    } finally {
      this.enviando.set(false);
      // A1: pase lo que pase, el estado real se ve en la lista.
      await this.cargar();
    }
  }

  protected async reabrir(m: MesDelCierre): Promise<void> {
    if (this.enviando()) return;
    const etiqueta = this.etiqueta(m.mes);
    const motivo = await firstValueFrom(
      this.dialog
        .open<MotivoDialogComponent, MotivoDialogData, string>(
          MotivoDialogComponent,
          {
            data: {
              titulo: `Reabrir ${etiqueta}`,
              advertencia:
                'Se borra el resultado guardado del mes (su estado de resultados pasa a preliminar). Al cerrarlo de nuevo se usarán el criterio y los porcentajes de prorrateo vigentes en ese momento.',
              accion: 'Reabrir',
              maxLength: MOTIVO_MAXIMO,
            },
            width: 'min(480px, 94vw)',
            disableClose: true,
          },
        )
        .afterClosed(),
    );
    if (!motivo) return;
    this.enviando.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.servicio.reabrir(m.mes, motivo));
      // El resumen de un cierre anterior ya no vale: el mes volvió a estar abierto.
      this.resumen.set(null);
      this.aviso.exito(`${etiqueta} se reabrió.`);
    } catch (error) {
      this.alFallar(
        error,
        'reabrir',
        m.mes,
        etiqueta,
        'No se pudo reabrir el mes',
      );
    } finally {
      this.enviando.set(false);
      await this.cargar();
    }
  }

  private alFallar(
    error: unknown,
    accion: 'cerrar' | 'reabrir',
    mes: string,
    etiqueta: string,
    operacion: string,
  ): void {
    const leido = leerErrorApi(error);
    if (leido.sinConexion) {
      // Pudo hacerse en el servidor: no se reintenta a ciegas (daría 400 «ya está cerrado»).
      this.aviso.error(
        'No hubo respuesta: revise el estado del mes en la lista antes de intentar de nuevo.',
      );
      return;
    }
    this.aviso.errorApi(error, operacion);
    this.error.set({ accion, mes, etiqueta, mensajes: leido.mensajes });
  }

  /** El criterio de prorrateo vigente, solo con `negocio.ver`; si no, no se pide nada que dé 403. */
  private async criterioVigente(): Promise<string | null> {
    if (!this.puedeVerNegocio()) return null;
    try {
      const negocio = await firstValueFrom(this.negocio.obtener());
      return this.criterio(negocio.criterioProrrateo);
    } catch {
      return null;
    }
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.meses.set(await firstValueFrom(this.servicio.listar()));
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron cargar los meses');
    } finally {
      this.cargando.set(false);
    }
  }
}

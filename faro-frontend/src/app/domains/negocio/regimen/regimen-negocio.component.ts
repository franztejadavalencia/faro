import {
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MODULOS } from '@shared/constants/modulos';
import { mesDeTexto, opcionDeMes } from '@shared/utils/mes.util';
import { CierreService } from '../../cierre/services/cierre.service';
import { Negocio, RegimenVigente } from '../models/negocio.model';
import { RegimenTributario } from '../models/regimen.model';
import { NegocioService } from '../services/negocio.service';
import { RegimenService } from '../services/regimen.service';
import {
  mesesParaCambiarRegimen,
  ultimoMesCerrado,
} from '../utils/meses-regimen.util';
import { tasaComoPorcentaje } from '../utils/tasa.util';
import {
  CambiarRegimenData,
  CambiarRegimenDialogComponent,
} from './cambiar-regimen-dialog.component';

export const MOTIVO_SIN_MESES =
  'No hay un mes disponible: el mes en curso ya tiene un cambio de régimen o los meses anteriores están cerrados. Podrá cambiarlo desde el mes siguiente.';

/**
 * Régimen tributario con su historial (V1b, decisiones 15 y 161): el vigente hoy con sus tasas, la línea
 * del tiempo y «Cambiar régimen». Los meses ofrecidos son los que el backend aceptaría; el último mes
 * cerrado sale de `GET /cierre` solo si el usuario puede verlo (si no, el backend decide).
 */
@Component({
  selector: 'app-regimen-negocio',
  imports: [MatButtonModule, MatCardModule, MatIconModule],
  templateUrl: './regimen-negocio.component.html',
  styleUrl: './regimen-negocio.component.scss',
})
export class RegimenNegocioComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly cierre = inject(CierreService);
  private readonly dialog = inject(MatDialog);
  private readonly negocios = inject(NegocioService);
  private readonly regimenes = inject(RegimenService);
  private readonly session = inject(SessionService);

  readonly negocio = input.required<Negocio>();
  /** El régimen que quedó vigente tras un cambio. */
  readonly cambiado = output<RegimenVigente>();

  protected readonly historial = signal<RegimenVigente[]>([]);
  protected readonly catalogo = signal<RegimenTributario[]>([]);
  protected readonly ultimoCerrado = signal<string | null>(null);
  protected readonly cargando = signal(true);
  protected readonly tasa = tasaComoPorcentaje;
  protected readonly motivoSinMeses = MOTIVO_SIN_MESES;

  protected readonly puedeEditar = computed(() =>
    this.session.puedeEditar(MODULOS.NEGOCIO),
  );
  protected readonly vigente = computed(() => this.negocio().regimenVigente);
  protected readonly meses = computed(() => {
    const ultima = this.historial()[0]?.fechaDesde ?? this.vigente().fechaDesde;
    return mesesParaCambiarRegimen({
      ultimaFechaDesde: ultima,
      ultimoCerrado: this.ultimoCerrado(),
    });
  });
  protected readonly otros = computed(() =>
    this.catalogo().filter((r) => r.codigo !== this.vigente().codigo),
  );

  ngOnInit(): void {
    void this.cargar();
  }

  protected desde(fecha: string): string {
    const mes = mesDeTexto(fecha);
    return mes ? opcionDeMes(mes).etiqueta : fecha;
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      const [historial, catalogo] = await Promise.all([
        firstValueFrom(this.negocios.historialRegimenes()),
        firstValueFrom(this.regimenes.catalogo()),
      ]);
      this.historial.set(historial);
      this.catalogo.set(catalogo);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo cargar el régimen tributario');
    }
    // Sin `cierre_mensual.ver` (o si falla) no se sabe el último cerrado: el backend decide.
    this.ultimoCerrado.set(null);
    if (this.session.puedeVer(MODULOS.CIERRE_MENSUAL)) {
      try {
        this.ultimoCerrado.set(
          ultimoMesCerrado(await firstValueFrom(this.cierre.listar())),
        );
      } catch {
        // se ofrecen los meses hasta el actual
      }
    }
    this.cargando.set(false);
  }

  protected cambiar(): void {
    const data: CambiarRegimenData = {
      regimenes: this.otros(),
      meses: this.meses(),
    };
    const ref = this.dialog.open<
      CambiarRegimenDialogComponent,
      CambiarRegimenData,
      RegimenVigente
    >(CambiarRegimenDialogComponent, {
      data,
      width: 'min(520px, 94vw)',
      disableClose: true,
    });
    ref.afterClosed().subscribe((nuevo) => {
      if (!nuevo) return;
      this.cambiado.emit(nuevo);
      void this.cargar();
    });
  }
}

import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { ConDatosSinEnviar } from '@core/guards/cambios-sin-enviar.guard';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';
import { MODULOS } from '@shared/constants/modulos';
import {
  CriterioProrrateo,
  Negocio,
  PorcentajeLinea,
} from '../models/negocio.model';
import { NegocioService } from '../services/negocio.service';
import { OPCIONES_PRORRATEO } from '../utils/etiquetas';
import {
  centesimasDe,
  porcentajeLegible,
  sumarPorcentajes,
  textoDeCentesimas,
} from '../utils/porcentaje.util';

export const AVISO_CIERRE_MANUAL =
  'Si el criterio es manual y los porcentajes no suman 100, el cierre del mes se rechaza.';

function porcentajeValido(control: AbstractControl): ValidationErrors | null {
  return centesimasDe(control.value as string) === null
    ? { porcentaje: true }
    : null;
}

/**
 * Criterio de prorrateo de los gastos indirectos (V1b, spec §5.4, decisiones 143 y 175) y, con
 * `MANUAL_LINEA`, el porcentaje de cada línea. La suma se lleva en vivo con enteros (centésimas) y solo
 * se guarda si es exactamente 100. Se puede elegir el criterio manual aunque aún no haya líneas (las
 * pantallas de líneas llegan en V2). Rige desde el próximo cierre.
 */
@Component({
  selector: 'app-prorrateo-negocio',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatRadioModule,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './prorrateo-negocio.component.html',
  styleUrl: './prorrateo-negocio.component.scss',
})
export class ProrrateoNegocioComponent implements ConDatosSinEnviar {
  private readonly aviso = inject(AvisoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly msg = inject(MsgService);
  private readonly servicio = inject(NegocioService);
  private readonly session = inject(SessionService);

  readonly negocio = input.required<Negocio>();
  readonly guardado = output<Negocio>();

  protected readonly opciones = OPCIONES_PRORRATEO;
  protected readonly avisoCierre = AVISO_CIERRE_MANUAL;
  protected readonly legible = porcentajeLegible;

  protected readonly puedeEditar = computed(() =>
    this.session.puedeEditar(MODULOS.NEGOCIO),
  );
  private readonly criterioGuardado = computed(
    () => this.negocio().criterioProrrateo,
  );
  /** Lo elegido en pantalla (aún sin guardar si difiere del guardado). */
  protected readonly criterio = signal<CriterioProrrateo>('PORCENTAJE_VENTAS');
  protected readonly criterioCambiado = computed(
    () => this.criterio() !== this.criterioGuardado(),
  );
  protected readonly enviandoCriterio = signal(false);

  // Porcentajes por línea.
  protected readonly lineas = signal<PorcentajeLinea[]>([]);
  protected readonly cargandoLineas = signal(false);
  protected readonly lineasCargadas = signal(false);
  protected readonly enviandoLineas = signal(false);
  protected readonly campos = new FormArray<FormControl<string>>([]);
  private readonly textos = signal<string[]>([]);
  private guardadosTexto: string[] = [];

  protected readonly esManual = computed(
    () => this.criterio() === 'MANUAL_LINEA',
  );
  protected readonly suma = computed(() => sumarPorcentajes(this.textos()));
  protected readonly lineasCambiadas = signal(false);
  protected readonly puedeGuardarLineas = computed(
    () =>
      this.puedeEditar() &&
      this.lineas().length > 0 &&
      this.suma().completo &&
      this.lineasCambiadas() &&
      !this.enviandoLineas(),
  );

  constructor() {
    effect(() => this.criterio.set(this.criterioGuardado()));
    // La tabla se pide la primera vez que se elige el criterio manual.
    effect(() => {
      if (this.esManual() && !this.lineasCargadas() && !this.cargandoLineas()) {
        void this.cargarLineas();
      }
    });
    this.campos.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((valores) => {
        this.textos.set(valores.map((v) => v ?? ''));
        this.lineasCambiadas.set(
          valores.some(
            (v, i) => this.normalizado(v ?? '') !== this.guardadosTexto[i],
          ),
        );
      });
  }

  haySinEnviar(): boolean {
    return this.criterioCambiado() || this.lineasCambiadas();
  }

  protected elegir(criterio: CriterioProrrateo): void {
    this.criterio.set(criterio);
  }

  protected descartarCriterio(): void {
    this.criterio.set(this.criterioGuardado());
  }

  protected async guardarCriterio(): Promise<void> {
    if (this.enviandoCriterio() || !this.puedeEditar()) return;
    this.enviandoCriterio.set(true);
    try {
      const negocio = await firstValueFrom(
        this.servicio.actualizar({ criterioProrrateo: this.criterio() }),
      );
      this.aviso.exito(
        'Criterio de prorrateo guardado. Rige desde el próximo cierre.',
      );
      this.guardado.emit(negocio);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo guardar el criterio de prorrateo');
    } finally {
      this.enviandoCriterio.set(false);
    }
  }

  private normalizado(texto: string): string {
    const c = centesimasDe(texto);
    return c === null ? texto : textoDeCentesimas(c);
  }

  private async cargarLineas(): Promise<void> {
    this.cargandoLineas.set(true);
    try {
      const datos = await firstValueFrom(this.servicio.prorrateoLineas());
      this.poner(datos.porcentajes);
      this.lineasCargadas.set(true);
    } catch (error) {
      this.aviso.errorApi(
        error,
        'No se pudieron cargar los porcentajes por línea',
      );
    } finally {
      this.cargandoLineas.set(false);
    }
  }

  private poner(porcentajes: PorcentajeLinea[]): void {
    this.lineas.set(porcentajes);
    this.guardadosTexto = porcentajes.map((p) =>
      this.normalizado(p.porcentaje),
    );
    this.campos.clear({ emitEvent: false });
    for (const p of porcentajes) {
      this.campos.push(
        new FormControl(this.normalizado(p.porcentaje), {
          nonNullable: true,
          validators: [porcentajeValido],
        }),
        { emitEvent: false },
      );
    }
    if (!this.puedeEditar()) this.campos.disable({ emitEvent: false });
    this.textos.set([...this.guardadosTexto]);
    this.lineasCambiadas.set(false);
  }

  protected async guardarLineas(): Promise<void> {
    if (!this.puedeGuardarLineas()) {
      if (this.campos.invalid) this.aviso.error(this.msg.errorForm);
      return;
    }
    this.enviandoLineas.set(true);
    try {
      const lineas = this.lineas();
      const datos = await firstValueFrom(
        this.servicio.guardarProrrateoLineas({
          porcentajes: lineas.map((l, i) => ({
            idLinea: l.idLinea,
            porcentaje: textoDeCentesimas(
              centesimasDe(this.campos.at(i).value) ?? 0,
            ),
          })),
        }),
      );
      this.poner(datos.porcentajes);
      this.aviso.exito('Porcentajes guardados. Rigen desde el próximo cierre.');
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron guardar los porcentajes');
    } finally {
      this.enviandoLineas.set(false);
    }
  }

  protected descartarLineas(): void {
    this.poner(
      this.lineas().map((l, i) => ({
        ...l,
        porcentaje: this.guardadosTexto[i],
      })),
    );
  }
}

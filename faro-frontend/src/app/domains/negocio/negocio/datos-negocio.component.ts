import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';

import { ConDatosSinEnviar } from '@core/guards/cambios-sin-enviar.guard';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';
import { MODULOS } from '@shared/constants/modulos';
import { FormatoFechaPipe } from '@shared/pipes/formato-fecha.pipe';
import { mesDeTexto, opcionDeMes } from '@shared/utils/mes.util';
import { Negocio } from '../models/negocio.model';
import { NegocioService } from '../services/negocio.service';
import { NOMBRE_VALUACION } from '../utils/etiquetas';

export const MOTIVO_FIJOS =
  'Se fijan al crear el negocio y no se pueden cambiar.';
export const MOTIVO_SIN_PERMISO_NEGOCIO =
  'No tiene permiso para editar los datos del negocio.';

/**
 * Datos del negocio (V1b, `negocio.ver` y `negocio.editar`): nombre y NIT editables (un NIT vacío lo
 * borra). El método de valuación y el mes de inicio se ven pero no se editan (decisiones 8 y 59): el
 * backend tampoco los acepta.
 */
@Component({
  selector: 'app-datos-negocio',
  imports: [
    FormatoFechaPipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    ReactiveFormsModule,
  ],
  templateUrl: './datos-negocio.component.html',
  styleUrl: './datos-negocio.component.scss',
})
export class DatosNegocioComponent implements ConDatosSinEnviar {
  private readonly aviso = inject(AvisoService);
  private readonly msg = inject(MsgService);
  private readonly servicio = inject(NegocioService);
  private readonly session = inject(SessionService);

  readonly negocio = input.required<Negocio>();
  /** El negocio ya guardado (con el nombre y el NIT nuevos). */
  readonly guardado = output<Negocio>();

  protected readonly enviando = signal(false);
  protected readonly puedeEditar = computed(() =>
    this.session.puedeEditar(MODULOS.NEGOCIO),
  );
  protected readonly motivoFijos = MOTIVO_FIJOS;
  protected readonly motivoSinPermiso = MOTIVO_SIN_PERMISO_NEGOCIO;
  protected readonly valuacion = computed(
    () => NOMBRE_VALUACION[this.negocio().metodoValuacion],
  );
  protected readonly mesInicio = computed(() => {
    const mes = mesDeTexto(this.negocio().fechaInicio);
    return mes ? opcionDeMes(mes).etiqueta : this.negocio().fechaInicio;
  });

  protected readonly form = inject(NonNullableFormBuilder).group({
    nombre: ['', [Validators.required, Validators.maxLength(200)]],
    nit: ['', [Validators.pattern(/^\s*(\d{5,20})?\s*$/)]],
  });

  // Solo reaccionan al nombre y al NIT guardados: un cambio de régimen no pisa lo que se está escribiendo.
  private readonly nombreGuardado = computed(() => this.negocio().nombre);
  private readonly nitGuardado = computed(() => this.negocio().nit ?? '');

  constructor() {
    effect(() => {
      this.form.reset({
        nombre: this.nombreGuardado(),
        nit: this.nitGuardado(),
      });
      if (!this.puedeEditar()) this.form.disable({ emitEvent: false });
    });
  }

  haySinEnviar(): boolean {
    return this.form.dirty;
  }

  protected descartar(): void {
    this.form.reset({ nombre: this.nombreGuardado(), nit: this.nitGuardado() });
  }

  protected async guardar(): Promise<void> {
    if (this.enviando() || !this.puedeEditar()) return;
    const nombre = this.form.controls.nombre.value.trim();
    if (!nombre || this.form.invalid) {
      this.form.markAllAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    const nit = this.form.controls.nit.value.trim();
    this.enviando.set(true);
    try {
      const negocio = await firstValueFrom(
        this.servicio.actualizar({ nombre, nit: nit === '' ? null : nit }),
      );
      this.form.markAsPristine();
      this.aviso.exito(this.msg.updated);
      this.guardado.emit(negocio);
    } catch (error) {
      this.aviso.errorApi(
        error,
        'No se pudieron guardar los datos del negocio',
      );
    } finally {
      this.enviando.set(false);
    }
  }
}

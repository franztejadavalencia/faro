import { Component, computed, inject, OnInit, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { format, isValid, parseISO } from 'date-fns';
import { firstValueFrom } from 'rxjs';

import { ConDatosSinEnviar } from '@core/guards/cambios-sin-enviar.guard';
import { leerErrorApi } from '@core/utils/aviso.util';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MODULOS } from '@shared/constants/modulos';
import { nuevaClaveEnvio } from '@shared/utils/clave-envio.util';
import { hoyEnNegocio } from '@shared/utils/fecha-negocio.util';
import { MEDIOS_PAGO, MedioPago } from '@shared/utils/medio-pago.util';
import { normalizarNumero } from '../../catalogo/utils/producto.util';
import { CategoriaGasto } from '../../negocio/models/categoria-gasto.model';
import { CategoriaGastoService } from '../../negocio/services/categoria-gasto.service';
import { CrearGasto } from '../models/gasto.model';
import { GastoService } from '../services/gasto.service';
import {
  DESCRIPCION_MAXIMA,
  esMontoPositivo,
  FACTURA_MAXIMA,
} from '../utils/gasto.util';

const deIso = (texto: string): Date | null => {
  const fecha = parseISO(texto);
  return isValid(fecha) ? fecha : null;
};
const aIso = (fecha: Date | null): string | null =>
  fecha && isValid(fecha) ? format(fecha, 'yyyy-MM-dd') : null;

/** Un monto mayor que 0 con hasta 2 decimales (el formato del backend, con coma o punto). */
function montoValido(
  control: AbstractControl<string>,
): ValidationErrors | null {
  const texto = control.value.trim();
  if (!texto) return null; // `required` lo dice
  return esMontoPositivo(texto) ? null : { monto: true };
}

/**
 * Nuevo gasto (V7, `/gastos/nuevo`): fecha, categoría, descripción, **monto pagado** (con impuestos), con o sin
 * factura, medio de pago y si se repite cada mes. El IVA y el neto los calcula el backend con el régimen de la
 * fecha; «Con factura» se muestra siempre y el 400 del backend lo explica (decisión 276).
 *
 * Las categorías salen de `GET /categorias-gasto` (`categorias_gasto.ver`): sin ese permiso el formulario lo
 * explica y no deja registrar (V7, respuesta 4).
 *
 * **`claveEnvio`** (decisiones 212 y 277): un UUID por formulario, el mismo en todo reintento. El backend devuelve el
 * **primer** gasto y no compara el cuerpo (decisión 209), así que tras un envío **sin respuesta** el formulario queda
 * de solo lectura con «Reenviar» y «Salir»; un 400 lo vuelve editable con la misma clave; un 200 es un gasto ya
 * guardado y va a su detalle.
 */
@Component({
  selector: 'app-gasto-form',
  imports: [
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './gasto-form.component.html',
  styleUrl: './gasto-form.component.scss',
})
export class GastoFormComponent implements OnInit, ConDatosSinEnviar {
  private readonly aviso = inject(AvisoService);
  private readonly categoriasServicio = inject(CategoriaGastoService);
  private readonly router = inject(Router);
  private readonly servicio = inject(GastoService);
  private readonly session = inject(SessionService);
  /** El cuerpo de un envío sin respuesta, para reenviarlo idéntico. */
  private cuerpoPendiente: CrearGasto | null = null;

  /** Un UUID por formulario (decisión 212): el mismo en todo reintento; un formulario nuevo trae otro. */
  protected readonly claveEnvio = nuevaClaveEnvio();
  protected readonly hoyFecha = deIso(hoyEnNegocio());
  protected readonly descripcionMaxima = DESCRIPCION_MAXIMA;
  protected readonly facturaMaxima = FACTURA_MAXIMA;
  protected readonly medios = MEDIOS_PAGO;

  protected readonly enviando = signal(false);
  protected readonly guardado = signal(false);
  /** Tras un envío sin respuesta: solo lectura, con «Reenviar» y «Salir». */
  protected readonly bloqueado = signal(false);
  protected readonly categorias = signal<CategoriaGasto[]>([]);
  protected readonly categoriasCargadas = signal(false);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    fecha: [null as Date | null, Validators.required],
    idCategoriaGasto: [null as number | null, Validators.required],
    descripcion: [
      '',
      [Validators.required, Validators.maxLength(DESCRIPCION_MAXIMA)],
    ],
    monto: ['', [Validators.required, montoValido]],
    conFactura: [false],
    numeroFactura: ['', Validators.maxLength(FACTURA_MAXIMA)],
    medioPago: ['EFECTIVO' as MedioPago],
    esRecurrente: [false],
  });

  /** Sin `categorias_gasto.ver` no hay de dónde elegir la categoría. */
  protected readonly puedeVerCategorias = computed(() =>
    this.session.puedeVer(MODULOS.CATEGORIAS_GASTO),
  );
  protected readonly sinCategorias = computed(
    () =>
      this.puedeVerCategorias() &&
      this.categoriasCargadas() &&
      this.categorias().length === 0,
  );

  ngOnInit(): void {
    this.form.controls.fecha.setValue(this.hoyFecha);
    void this.cargarCategorias();
  }

  haySinEnviar(): boolean {
    if (this.guardado()) return false;
    const v = this.form.getRawValue();
    return (
      !!v.descripcion.trim() ||
      !!v.monto.trim() ||
      !!v.numeroFactura.trim() ||
      v.idCategoriaGasto !== null
    );
  }

  /** Apagar «Con factura» borra el número: el backend lo rechaza sin factura. */
  protected alCambiarFactura(conFactura: boolean): void {
    if (!conFactura) this.form.controls.numeroFactura.setValue('');
  }

  protected async registrar(): Promise<void> {
    if (this.enviando() || this.bloqueado()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.aviso.error('Revise el formulario: hay datos sin completar.');
      return;
    }
    await this.enviar(this.armar());
  }

  /** Solo tras un envío sin respuesta: el mismo cuerpo con la misma clave. */
  protected async reenviar(): Promise<void> {
    if (this.enviando() || !this.cuerpoPendiente) return;
    await this.enviar(this.cuerpoPendiente);
  }

  private async enviar(cuerpo: CrearGasto): Promise<void> {
    this.enviando.set(true);
    try {
      const { gasto, repetida } = await firstValueFrom(
        this.servicio.crear(cuerpo),
      );
      this.guardado.set(true);
      this.aviso.exito(
        repetida
          ? `Este gasto ya estaba registrado con el número ${gasto.numero}.`
          : `Gasto ${gasto.numero} registrado.`,
      );
      await this.router.navigate(['/gastos', gasto.idGasto]);
    } catch (error) {
      const leido = leerErrorApi(error);
      if (leido.sinConexion) {
        // Puede haberse guardado: con la misma clave, el backend devuelve el primer gasto y no compara el
        // cuerpo (decisión 209). Se bloquea para que nadie corrija creyendo que se guarda la corrección.
        this.cuerpoPendiente = cuerpo;
        this.bloquear(true);
        this.aviso.error(
          'No sabemos si se registró: vuelva a enviarlo; si ya estaba, verá el gasto guardado.',
        );
      } else {
        // Un 400 no consume la clave: el formulario vuelve a ser editable con la misma.
        this.cuerpoPendiente = null;
        this.bloquear(false);
        this.aviso.errorApi(error, 'No se pudo registrar el gasto');
      }
    } finally {
      this.enviando.set(false);
    }
  }

  private bloquear(bloqueado: boolean): void {
    this.bloqueado.set(bloqueado);
    if (bloqueado) this.form.disable();
    else this.form.enable();
  }

  private armar(): CrearGasto {
    const v = this.form.getRawValue();
    const numeroFactura = v.numeroFactura.trim();
    return {
      fecha: aIso(v.fecha) as string,
      idCategoriaGasto: v.idCategoriaGasto as number,
      descripcion: v.descripcion.trim(),
      monto: normalizarNumero(v.monto),
      conFactura: v.conFactura,
      ...(v.conFactura && numeroFactura ? { numeroFactura } : {}),
      medioPago: v.medioPago,
      esRecurrente: v.esRecurrente,
      claveEnvio: this.claveEnvio,
    };
  }

  /** Solo con `categorias_gasto.ver`: sin él no se pide nada que dé 403. Solo las activas. */
  private async cargarCategorias(): Promise<void> {
    if (!this.puedeVerCategorias()) return;
    try {
      this.categorias.set(
        await firstValueFrom(this.categoriasServicio.listar()),
      );
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron cargar las categorías');
    } finally {
      this.categoriasCargadas.set(true);
    }
  }
}

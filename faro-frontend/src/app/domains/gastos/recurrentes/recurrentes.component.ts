import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { format, isValid, parseISO } from 'date-fns';
import { firstValueFrom } from 'rxjs';

import { ConDatosSinEnviar } from '@core/guards/cambios-sin-enviar.guard';
import { leerErrorApi } from '@core/utils/aviso.util';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { hoyEnNegocio } from '@shared/utils/fecha-negocio.util';
import { normalizarNumero } from '../../catalogo/utils/producto.util';
import {
  GastoACopiar,
  GastoRecurrente,
  ResultadoCopia,
} from '../models/gasto.model';
import { GastoService } from '../services/gasto.service';
import {
  esMontoPositivo,
  FACTURA_MAXIMA,
  mesAnteriorTexto,
} from '../utils/gasto.util';

/** Una fila de la copia: el recurrente de origen y lo que el usuario corrige. */
interface FilaCopia {
  origen: GastoRecurrente;
  marcado: boolean;
  /** Por defecto el monto del origen. */
  monto: string;
  /** La factura del mes; la del origen no se copia. */
  numeroFactura: string;
  /** «Seguirá el mes siguiente» (`esRecurrente`, por defecto sí). */
  seguira: boolean;
}

const deIso = (texto: string): Date | null => {
  const fecha = parseISO(texto);
  return isValid(fecha) ? fecha : null;
};
const aIso = (fecha: Date | null): string | null =>
  fecha && isValid(fecha) ? format(fecha, 'yyyy-MM-dd') : null;

/**
 * Copiar del mes anterior (V7, `/gastos/recurrentes`, decisiones 210 y 211): lista los gastos recurrentes del mes
 * **anterior al de la fecha** elegida (una sola para toda la copia, por defecto hoy), deja quitar los que no se
 * copian, corregir el monto, poner la factura del mes y cortar la cadena («Seguirá el mes siguiente»). Cambiar la
 * fecha vuelve a pedir la lista. Los ya copiados salen deshabilitados con su enlace.
 *
 * **No lleva `claveEnvio`**: la copia es idempotente por `uq_gasto_origen` (decisión 212), así que tras un corte se
 * puede volver a copiar sin bloquear nada; lo ya copiado vuelve en `yaCopiados`, sin duplicar. El régimen no se lee en
 * el cliente (decisión 276): si el de la fecha ya no factura, la copia va sin factura y un número de factura da 400
 * (el aviso lo explica, A1).
 */
@Component({
  selector: 'app-recurrentes',
  imports: [
    MatButtonModule,
    MatCheckboxModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MonedaPipe,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './recurrentes.component.html',
  styleUrl: './recurrentes.component.scss',
})
export class RecurrentesComponent implements OnInit, ConDatosSinEnviar {
  private readonly aviso = inject(AvisoService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly servicio = inject(GastoService);

  protected readonly hoyFecha = deIso(hoyEnNegocio());
  protected readonly facturaMaxima = FACTURA_MAXIMA;
  /** La fecha de la copia; el control del calendario va aparte. */
  protected readonly fecha = new FormControl<Date | null>(this.hoyFecha);

  protected readonly fechaIso = signal(hoyEnNegocio());
  protected readonly filas = signal<FilaCopia[]>([]);
  protected readonly cargando = signal(false);
  protected readonly enviando = signal(false);
  protected readonly intentado = signal(false);
  protected readonly resultado = signal<ResultadoCopia | null>(null);
  /** Los mensajes del backend de la última copia rechazada (el formulario se conserva). */
  protected readonly errorCopia = signal<string[] | null>(null);

  protected readonly mes = computed(() => mesAnteriorTexto(this.fechaIso()));
  protected readonly hayConFactura = computed(() =>
    this.filas().some((f) => f.origen.conFactura && !f.origen.yaCopiado),
  );
  protected readonly marcadas = computed(
    () => this.filas().filter((f) => f.marcado && !f.origen.yaCopiado).length,
  );
  /** El 400 por el número de factura: se explica por qué (el régimen de la fecha ya no factura). */
  protected readonly ayudaFactura = computed(() =>
    (this.errorCopia() ?? []).some((m) => /número de factura/i.test(m)),
  );
  protected readonly errores = computed(() => {
    const porGasto = new Map<number, string>();
    for (const f of this.filas()) {
      const e = this.errorDe(f);
      if (e) porGasto.set(f.origen.idGasto, e);
    }
    return porGasto;
  });

  ngOnInit(): void {
    void this.cargar();
  }

  haySinEnviar(): boolean {
    return this.filas().some(
      (f) =>
        !f.origen.yaCopiado &&
        (!f.marcado ||
          f.monto !== f.origen.bruto ||
          !!f.numeroFactura.trim() ||
          !f.seguira),
    );
  }

  /** Cambiar la fecha vuelve a pedir la lista; con cambios sin copiar, antes se pregunta. */
  protected async alElegirFecha(nueva: Date | null): Promise<void> {
    const iso = aIso(nueva);
    if (!iso || iso === this.fechaIso()) return;
    if (this.haySinEnviar()) {
      const acepta = await this.confirmacion.confirmar({
        titulo: 'Cambiar la fecha',
        mensaje:
          'Con otra fecha cambia el mes de origen y se arma de nuevo la lista: se pierden los cambios que hizo. ¿Continuar?',
        textoAceptar: 'Cambiar',
        textoCancelar: 'Quedarme',
      });
      if (!acepta) {
        this.fecha.setValue(deIso(this.fechaIso()), { emitEvent: false });
        return;
      }
    }
    this.fechaIso.set(iso);
    this.resultado.set(null);
    await this.cargar();
  }

  protected marcar(idGasto: number, marcado: boolean): void {
    this.cambiar(idGasto, { marcado });
  }

  protected escribirMonto(idGasto: number, monto: string): void {
    this.cambiar(idGasto, { monto });
  }

  protected escribirFactura(idGasto: number, numeroFactura: string): void {
    this.cambiar(idGasto, { numeroFactura });
  }

  protected seguirAlMesSiguiente(idGasto: number, seguira: boolean): void {
    this.cambiar(idGasto, { seguira });
  }

  protected async copiar(): Promise<void> {
    if (this.enviando()) return;
    this.intentado.set(true);
    if (this.marcadas() === 0) {
      this.aviso.error('Elija al menos un gasto para copiar.');
      return;
    }
    if (this.errores().size > 0) {
      this.aviso.error('Revise los montos: hay datos sin completar.');
      return;
    }
    this.enviando.set(true);
    this.errorCopia.set(null);
    try {
      const resultado = await firstValueFrom(
        this.servicio.copiarRecurrentes({
          fecha: this.fechaIso(),
          gastos: this.armar(),
        }),
      );
      this.resultado.set(resultado);
      this.intentado.set(false);
      this.aviso.exito(
        resultado.copiados.length === 1
          ? 'Se copió 1 gasto.'
          : `Se copiaron ${resultado.copiados.length} gastos.`,
      );
      // La lista vuelve a armarse: lo recién copiado sale como «ya copiado».
      await this.cargar();
    } catch (error) {
      const leido = leerErrorApi(error);
      if (leido.sinConexion) {
        // La copia es idempotente: se puede volver a copiar sin duplicar.
        this.aviso.error(
          'No hubo respuesta del servidor. Puede volver a copiar: lo que ya se copió no se duplica.',
        );
      } else {
        this.errorCopia.set(leido.mensajes);
        this.aviso.errorApi(error, 'No se pudo copiar los gastos');
      }
    } finally {
      this.enviando.set(false);
    }
  }

  /** Solo lo marcado; el monto solo viaja si cambió, y `esRecurrente` solo si se corta la cadena. */
  private armar(): GastoACopiar[] {
    return this.filas()
      .filter((f) => f.marcado && !f.origen.yaCopiado)
      .map((f) => {
        const numero = f.numeroFactura.trim();
        return {
          idGastoOrigen: f.origen.idGasto,
          ...(f.monto !== f.origen.bruto
            ? { monto: normalizarNumero(f.monto) }
            : {}),
          ...(numero ? { numeroFactura: numero } : {}),
          ...(f.seguira ? {} : { esRecurrente: false }),
        };
      });
  }

  private errorDe(f: FilaCopia): string | null {
    if (!f.marcado || f.origen.yaCopiado) return null;
    const monto = f.monto.trim();
    if (!monto) return this.intentado() ? 'Indique el monto.' : null;
    if (f.monto !== f.origen.bruto && !esMontoPositivo(monto)) {
      return 'Use un número mayor que 0, con hasta 2 decimales.';
    }
    return null;
  }

  private cambiar(idGasto: number, cambios: Partial<FilaCopia>): void {
    this.filas.update((fs) =>
      fs.map((f) => (f.origen.idGasto === idGasto ? { ...f, ...cambios } : f)),
    );
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      const recurrentes = await firstValueFrom(
        this.servicio.recurrentes(this.fechaIso()),
      );
      this.filas.set(
        recurrentes.map((origen) => ({
          origen,
          marcado: !origen.yaCopiado,
          monto: origen.bruto,
          numeroFactura: '',
          seguira: true,
        })),
      );
    } catch (error) {
      this.filas.set([]);
      this.aviso.errorApi(
        error,
        'No se pudieron cargar los gastos recurrentes',
      );
    } finally {
      this.cargando.set(false);
    }
  }
}

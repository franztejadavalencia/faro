import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom, Observable } from 'rxjs';

import { leerErrorApi } from '@core/utils/aviso.util';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';
import { NegocioAdmin } from '../models/plataforma.model';
import { PlataformaService } from '../services/plataforma.service';

export type AccionNegocio =
  | 'SUSPENDER'
  | 'ACTIVAR'
  | 'RESTABLECER_CLAVE'
  | 'DESBLOQUEAR'
  | 'RESTABLECER_2FA';

export interface AccionNegocioData {
  accion: AccionNegocio;
  negocio: NegocioAdmin;
}

interface Definicion {
  titulo: string;
  boton: string;
  exito: string;
  motivoObligatorio: boolean;
  /** Pide el código 2FA del admin (reautenticación, decisión 235). */
  pideCodigo: boolean;
  advertencia: (negocio: NegocioAdmin) => string;
}

const dueno = (n: NegocioAdmin): string => n.dueno?.nombre ?? 'El dueño';

export const ACCIONES: Readonly<Record<AccionNegocio, Definicion>> = {
  SUSPENDER: {
    titulo: 'Suspender negocio',
    boton: 'Suspender',
    exito: 'Negocio suspendido.',
    motivoObligatorio: true,
    pideCodigo: false,
    advertencia: (n) =>
      `Nadie de «${n.nombre}» podrá entrar y las sesiones abiertas se cierran.`,
  },
  ACTIVAR: {
    titulo: 'Activar negocio',
    boton: 'Activar',
    exito: 'Negocio activado.',
    motivoObligatorio: false,
    pideCodigo: false,
    advertencia: (n) => `Los usuarios de «${n.nombre}» podrán volver a entrar.`,
  },
  RESTABLECER_CLAVE: {
    titulo: 'Restablecer la clave del dueño',
    boton: 'Restablecer clave',
    exito: 'Clave restablecida.',
    motivoObligatorio: false,
    pideCodigo: true,
    advertencia: (n) =>
      `Se genera una clave temporal para ${dueno(n)}, que se muestra una sola vez. Sus sesiones abiertas se cierran y deberá cambiarla al entrar.`,
  },
  DESBLOQUEAR: {
    titulo: 'Desbloquear al dueño',
    boton: 'Desbloquear',
    exito: 'Dueño desbloqueado.',
    motivoObligatorio: false,
    pideCodigo: false,
    advertencia: (n) => `${dueno(n)} podrá volver a intentar entrar.`,
  },
  RESTABLECER_2FA: {
    titulo: 'Restablecer la verificación en dos pasos',
    boton: 'Restablecer 2FA',
    exito: 'Verificación en dos pasos restablecida.',
    motivoObligatorio: true,
    pideCodigo: true,
    advertencia: (n) =>
      `${dueno(n)} dejará de necesitar su código para entrar y sus sesiones abiertas se cierran. Compruebe su identidad antes de continuar.`,
  },
};

export const MAX_MOTIVO = 300;
export const TEXTO_CLAVE_DUDOSA =
  'La clave pudo haber cambiado. Restablézcala otra vez para obtener una nueva.';

/**
 * Una acción del admin sobre un negocio (V12): advertencia, motivo y, si toca, su código 2FA. Un 400
 * o un 429 dejan el diálogo abierto (se corrige sin reescribir el motivo); cualquier otro error lo
 * cierra. Cierra con `true` si llegó a llamar a la API, para que la lista se vuelva a pedir.
 *
 * La **clave temporal** vive solo en la señal `claveTemporal` (A1): se muestra como texto, no va a
 * avisos ni a logs, y sin la casilla no se cierra. Se abre con `disableClose` y sin
 * `closeOnNavigation`; si la sesión se cierra, el diálogo se cierra y la descarta.
 */
@Component({
  selector: 'app-accion-negocio-dialog',
  imports: [
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    ReactiveFormsModule,
  ],
  templateUrl: './accion-negocio-dialog.component.html',
  styleUrl: './accion-negocio-dialog.component.scss',
})
export class AccionNegocioDialogComponent {
  private readonly aviso = inject(AvisoService);
  private readonly dialogRef = inject(
    MatDialogRef<AccionNegocioDialogComponent, boolean>,
  );
  private readonly msg = inject(MsgService);
  private readonly plataforma = inject(PlataformaService);
  private readonly session = inject(SessionService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly data = inject<AccionNegocioData>(MAT_DIALOG_DATA);
  protected readonly def = ACCIONES[this.data.accion];
  protected readonly advertencia = this.def.advertencia(this.data.negocio);
  protected readonly maxMotivo = MAX_MOTIVO;

  protected readonly form = this.fb.group({
    motivo: this.fb.control('', [
      Validators.maxLength(MAX_MOTIVO),
      ...(this.def.motivoObligatorio ? [Validators.pattern(/\S/)] : []),
      ...(this.def.motivoObligatorio ? [Validators.required] : []),
    ]),
    codigo: this.fb.control(
      '',
      this.def.pideCodigo
        ? [Validators.required, Validators.maxLength(20)]
        : [],
    ),
  });

  protected readonly enviando = signal(false);
  protected readonly claveTemporal = signal<string | null>(null);
  protected readonly anotada = signal(false);
  protected readonly copiaFallida = signal(false);
  private intentado = false;

  /** Recargar o cerrar la pestaña con la clave sin anotar pide confirmación. */
  private readonly alSalir = (evento: BeforeUnloadEvent): void => {
    if (this.claveTemporal() && !this.anotada()) evento.preventDefault();
  };

  constructor() {
    window.addEventListener('beforeunload', this.alSalir);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('beforeunload', this.alSalir);
      this.claveTemporal.set(null);
    });
    effect(() => {
      if (!this.session.sesion()) this.terminar();
    });
  }

  protected async enviar(): Promise<void> {
    if (this.enviando() || this.claveTemporal()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    this.enviando.set(true);
    this.intentado = true;
    try {
      const clave = await this.llamar();
      this.form.controls.codigo.reset();
      if (clave === null) {
        this.aviso.exito(this.def.exito);
        this.terminar();
      } else {
        this.claveTemporal.set(clave);
      }
    } catch (error) {
      this.alFallar(error);
    } finally {
      this.enviando.set(false);
    }
  }

  protected cancelar(): void {
    if (this.enviando()) return;
    this.terminar();
  }

  protected async copiar(): Promise<void> {
    const clave = this.claveTemporal();
    if (!clave) return;
    try {
      // Sin contexto seguro (la IP de la red local) `navigator.clipboard` no existe.
      await navigator.clipboard.writeText(clave);
      this.copiaFallida.set(false);
      this.aviso.exito(this.msg.copied);
    } catch {
      this.copiaFallida.set(true);
    }
  }

  protected cerrarConClave(): void {
    if (this.anotada()) this.terminar();
  }

  private terminar(): void {
    this.claveTemporal.set(null);
    this.dialogRef.close(this.intentado);
  }

  private alFallar(error: unknown): void {
    this.aviso.errorApi(error, `No se pudo completar: ${this.def.titulo}`);
    this.form.controls.codigo.reset();
    const estado = leerErrorApi(error).estadoHttp;
    if (estado === 400 || estado === 429) return;
    if (
      this.data.accion === 'RESTABLECER_CLAVE' &&
      (estado === undefined || estado >= 500)
    ) {
      this.aviso.advertencia(TEXTO_CLAVE_DUDOSA);
    }
    this.terminar();
  }

  /** La clave temporal si la acción la devuelve; si no, `null`. */
  private async llamar(): Promise<string | null> {
    const id = this.data.negocio.idNegocio;
    const { motivo: texto, codigo } = this.form.getRawValue();
    const motivo = texto.trim();
    const opcional = motivo || undefined;
    const hacer = <T>(peticion: Observable<T>) => firstValueFrom(peticion);
    switch (this.data.accion) {
      case 'SUSPENDER':
        await hacer(this.plataforma.suspender(id, motivo));
        return null;
      case 'ACTIVAR':
        await hacer(this.plataforma.activar(id, opcional));
        return null;
      case 'DESBLOQUEAR':
        await hacer(this.plataforma.desbloquear(id, opcional));
        return null;
      case 'RESTABLECER_2FA':
        await hacer(this.plataforma.restablecer2fa(id, codigo.trim(), motivo));
        return null;
      case 'RESTABLECER_CLAVE': {
        const respuesta = await hacer(
          this.plataforma.restablecerClave(id, codigo.trim(), opcional),
        );
        return respuesta.claveTemporal;
      }
    }
  }
}

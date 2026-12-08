import {
  Component,
  effect,
  ElementRef,
  inject,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';

import { leerErrorApi } from '@core/utils/aviso.util';
import { RespuestaConfigurar2fa } from '@models/auth/sesion.model';
import { AuthService } from '@services/auth/auth.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';
import { CodigosRespaldoComponent } from '@shared/components/codigos-respaldo/codigos-respaldo.component';
import { QrEnrolamientoComponent } from '@shared/components/qr-enrolamiento/qr-enrolamiento.component';
import { PATRON_CODIGO_APP } from '../verificar-2fa/verificar-2fa.component';

export type PasoConfigurar = 'escanear' | 'codigos';

/**
 * Paso «configurar» del login (F5): QR y clave manual, el primer código que activa la 2FA y, **una
 * sola vez**, los 10 códigos de respaldo. `AuthService.verificar2fa` olvida el estado 2FA al activar,
 * así que este componente conserva su propio paso (A1): los códigos siguen visibles hasta que se
 * confirma que se guardaron. El secreto, el QR y los códigos viven solo en señales del componente y
 * se descartan al destruirlo (A2).
 */
@Component({
  selector: 'app-configurar-2fa',
  imports: [
    CodigosRespaldoComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    QrEnrolamientoComponent,
    ReactiveFormsModule,
  ],
  templateUrl: './configurar-2fa.component.html',
  styleUrl: './configurar-2fa.component.scss',
})
export class Configurar2faComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly aviso = inject(AvisoService);
  private readonly msg = inject(MsgService);
  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');

  /** La sesión ya está guardada y los códigos confirmados: seguir al destino. */
  readonly terminado = output<void>();
  /** Volver al formulario de clave (descarta el token temporal). */
  readonly volver = output<void>();

  protected readonly paso = signal<PasoConfigurar>('escanear');
  protected readonly datos = signal<RespuestaConfigurar2fa | null>(null);
  protected readonly cargando = signal(true);
  protected readonly enviando = signal(false);
  protected readonly codigos = signal<string[]>([]);
  protected readonly guardados = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    codigo: [
      '',
      [
        (c: AbstractControl): ValidationErrors | null => {
          const valor = String(c.value ?? '').replace(/\s/g, '');
          if (!valor) return { required: true };
          return PATRON_CODIGO_APP.test(valor) ? null : { formato: true };
        },
      ],
    ],
  });

  constructor() {
    // El campo aparece cuando llega el QR: el foco va a él en ese momento.
    effect(() => {
      const campo = this.campo()?.nativeElement;
      // Fuera de la detección de cambios: enfocar cambia el estado visual del campo.
      if (campo) queueMicrotask(() => campo.focus());
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      this.datos.set(await firstValueFrom(this.auth.configurar2fa()));
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo preparar la verificación');
      if (leerErrorApi(error).estadoHttp === 409) this.volver.emit();
    } finally {
      this.cargando.set(false);
    }
  }

  protected async activar(): Promise<void> {
    if (this.enviando()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    this.enviando.set(true);
    try {
      const respuesta = await firstValueFrom(
        this.auth.verificar2fa(
          this.form.controls.codigo.value.replace(/\s/g, ''),
        ),
      );
      const codigos = respuesta.codigosRespaldo ?? [];
      // El secreto y el QR ya no hacen falta: salen de memoria.
      this.datos.set(null);
      this.form.controls.codigo.reset('');
      if (codigos.length === 0) {
        this.terminado.emit();
        return;
      }
      this.codigos.set(codigos);
      this.paso.set('codigos');
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo activar');
      if (leerErrorApi(error).estadoHttp === 409) {
        this.volver.emit();
        return;
      }
      this.form.controls.codigo.reset('');
      this.campo()?.nativeElement.focus();
    } finally {
      this.enviando.set(false);
    }
  }

  protected continuar(): void {
    if (!this.guardados()) return;
    this.codigos.set([]);
    this.terminado.emit();
  }
}

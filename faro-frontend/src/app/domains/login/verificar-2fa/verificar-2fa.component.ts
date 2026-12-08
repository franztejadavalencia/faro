import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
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

import { AuthService } from '@services/auth/auth.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';

export type ModoCodigo = 'app' | 'respaldo';

/** Código de la app: 6 dígitos. */
export const PATRON_CODIGO_APP = /^\d{6}$/;
/** Código de respaldo: `XXXXX-XXXXX`; el backend también acepta minúsculas y sin guion. */
export const PATRON_CODIGO_RESPALDO = /^[A-Za-z0-9]{5}-?[A-Za-z0-9]{5}$/;

/** Lo escrito sin espacios; el backend normaliza mayúsculas y guiones. */
export function codigoParaEnviar(texto: string): string {
  return texto.replace(/\s/g, '');
}

/**
 * Paso «verificar» del login con la 2FA activa (F5): código de la app o, con el enlace, uno de
 * respaldo. Al terminar avisa con `terminado` (la sesión ya quedó guardada); «Volver a ingresar»
 * avisa con `volver`. El mensaje de un fallo es el del backend: responde 401 igual para código
 * malo, token vencido y cuenta bloqueada (respuesta 4).
 */
@Component({
  selector: 'app-verificar-2fa',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
  ],
  templateUrl: './verificar-2fa.component.html',
  styleUrl: './verificar-2fa.component.scss',
})
export class Verificar2faComponent {
  private readonly auth = inject(AuthService);
  private readonly aviso = inject(AvisoService);
  private readonly msg = inject(MsgService);
  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');

  readonly terminado = output<void>();
  readonly volver = output<void>();

  protected readonly modo = signal<ModoCodigo>('app');
  protected readonly enviando = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    codigo: ['', [(c: AbstractControl) => this.validarCodigo(c)]],
  });

  constructor() {
    // Después del primer render: enfocar antes cambia el estado del campo a mitad de la detección.
    afterNextRender(() => this.enfocar());
  }

  protected alternarModo(): void {
    this.modo.set(this.modo() === 'app' ? 'respaldo' : 'app');
    this.form.controls.codigo.reset('');
    this.enfocar();
  }

  protected async verificar(): Promise<void> {
    if (this.enviando()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    this.enviando.set(true);
    try {
      await firstValueFrom(
        this.auth.verificar2fa(
          codigoParaEnviar(this.form.controls.codigo.value),
        ),
      );
      this.terminado.emit();
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo verificar');
      this.form.controls.codigo.reset('');
      this.enfocar();
    } finally {
      this.enviando.set(false);
    }
  }

  private validarCodigo(control: AbstractControl): ValidationErrors | null {
    const valor = codigoParaEnviar(String(control.value ?? ''));
    if (!valor) return { required: true };
    const patron =
      this.modo() === 'app' ? PATRON_CODIGO_APP : PATRON_CODIGO_RESPALDO;
    return patron.test(valor) ? null : { formato: true };
  }

  private enfocar(): void {
    this.campo()?.nativeElement.focus();
  }
}

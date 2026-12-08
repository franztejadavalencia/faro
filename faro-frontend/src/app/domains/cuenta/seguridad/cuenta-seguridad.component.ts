import { Component, inject, OnInit, signal } from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';

import { leerErrorApi } from '@core/utils/aviso.util';
import { RespuestaConfigurar2fa } from '@models/auth/sesion.model';
import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';
import { CodigosRespaldoComponent } from '@shared/components/codigos-respaldo/codigos-respaldo.component';
import { QrEnrolamientoComponent } from '@shared/components/qr-enrolamiento/qr-enrolamiento.component';
import { EstadoCuenta2fa } from '../models/cuenta-2fa.model';
import {
  ReautenticarData,
  ReautenticarDialogComponent,
  ReautenticarResultado,
} from '../reautenticar/reautenticar-dialog.component';
import { Cuenta2faService } from '../services/cuenta-2fa.service';

export type VistaCuenta = 'estado' | 'clave' | 'escanear' | 'codigos';

export const TEXTO_SOLO_DUENO =
  'Solo el dueño del negocio puede configurar la verificación en dos pasos de su cuenta.';

const PATRON_CODIGO_APP = /^\d{6}$/;

/**
 * Seguridad de la cuenta del dueño (F6c, `/cuenta/seguridad`, decisión 97): activar la verificación en
 * dos pasos (clave → QR → primer código → códigos de respaldo **una sola vez**), desactivarla y generar
 * códigos nuevos. Activar y desactivar cierran las demás sesiones de la cuenta (`version_sesion`): se
 * avisa antes, y `Cuenta2faService` guarda la sesión nueva antes de mostrar los códigos. La vista propia
 * (`vista`) conserva los códigos aunque la sesión ya cambió (como el login de F5, A1). El secreto, el QR, la
 * clave y los códigos viven solo en señales y formularios del componente.
 */
@Component({
  selector: 'app-cuenta-seguridad',
  imports: [
    CodigosRespaldoComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    QrEnrolamientoComponent,
    ReactiveFormsModule,
  ],
  templateUrl: './cuenta-seguridad.component.html',
  styleUrl: './cuenta-seguridad.component.scss',
})
export class CuentaSeguridadComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly cuenta = inject(Cuenta2faService);
  private readonly dialog = inject(MatDialog);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly msg = inject(MsgService);

  protected readonly textoSoloDueno = TEXTO_SOLO_DUENO;
  protected readonly vista = signal<VistaCuenta>('estado');
  protected readonly estado = signal<EstadoCuenta2fa | null>(null);
  protected readonly cargando = signal(true);
  protected readonly soloDueno = signal(false);
  protected readonly enviando = signal(false);
  protected readonly datos = signal<RespuestaConfigurar2fa | null>(null);
  protected readonly codigos = signal<string[]>([]);
  protected readonly guardados = signal(false);

  protected readonly formClave = this.fb.group({
    clave: ['', [Validators.required]],
  });
  protected readonly formCodigo = this.fb.group({
    codigo: ['', [Validators.required, Validators.pattern(PATRON_CODIGO_APP)]],
  });

  ngOnInit(): void {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.estado.set(await firstValueFrom(this.cuenta.estado()));
    } catch (error) {
      if (leerErrorApi(error).estadoHttp === 403) this.soloDueno.set(true);
      else
        this.aviso.errorApi(
          error,
          'No se pudo cargar la seguridad de la cuenta',
        );
    } finally {
      this.cargando.set(false);
    }
  }

  protected empezar(): void {
    this.formClave.reset();
    this.vista.set('clave');
  }

  protected volverAlEstado(): void {
    this.datos.set(null);
    this.formClave.reset();
    this.formCodigo.reset();
    this.vista.set('estado');
  }

  protected async pedirQr(): Promise<void> {
    if (this.enviando()) return;
    if (this.formClave.invalid) {
      this.formClave.markAllAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    this.enviando.set(true);
    try {
      this.datos.set(
        await firstValueFrom(
          this.cuenta.configurar(this.formClave.controls.clave.value),
        ),
      );
      this.formClave.reset();
      this.vista.set('escanear');
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo preparar la verificación');
      this.formClave.reset();
    } finally {
      this.enviando.set(false);
    }
  }

  protected async activar(): Promise<void> {
    if (this.enviando()) return;
    if (this.formCodigo.invalid) {
      this.formCodigo.markAllAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    this.enviando.set(true);
    try {
      const respuesta = await firstValueFrom(
        this.cuenta.activar(
          this.formCodigo.controls.codigo.value.replace(/\s/g, ''),
        ),
      );
      // La sesión nueva ya se guardó en el servicio; los códigos se muestran una sola vez.
      this.datos.set(null);
      this.formCodigo.reset();
      this.mostrarCodigos(respuesta.codigosRespaldo);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo activar');
      this.formCodigo.reset();
    } finally {
      this.enviando.set(false);
    }
  }

  protected async desactivar(): Promise<void> {
    const resultado = await this.abrirReautenticar<unknown>({
      titulo: 'Desactivar la verificación en dos pasos',
      advertencia:
        'Su cuenta quedará protegida solo por la contraseña y se cerrarán sus sesiones en otros dispositivos.',
      textoAceptar: 'Desactivar',
      peligro: true,
      ejecutar: (clave, codigo) => this.cuenta.desactivar(clave, codigo),
    });
    if (!resultado) return;
    this.aviso.exito('Verificación en dos pasos desactivada.');
    await this.cargar();
  }

  protected async regenerar(): Promise<void> {
    const resultado = await this.abrirReautenticar<string[]>({
      titulo: 'Generar códigos de respaldo nuevos',
      advertencia: 'Los códigos anteriores dejarán de servir.',
      textoAceptar: 'Generar',
      ejecutar: (clave, codigo) => this.cuenta.regenerarCodigos(clave, codigo),
    });
    if (resultado) this.mostrarCodigos(resultado.valor);
  }

  protected continuarTrasCodigos(): void {
    if (!this.guardados()) return;
    this.codigos.set([]);
    this.guardados.set(false);
    this.vista.set('estado');
    void this.cargar();
  }

  private mostrarCodigos(codigos: string[]): void {
    this.codigos.set(codigos);
    this.guardados.set(false);
    this.vista.set('codigos');
  }

  private abrirReautenticar<T>(
    data: ReautenticarData<T>,
  ): Promise<ReautenticarResultado<T> | undefined> {
    return firstValueFrom(
      this.dialog
        .open<
          ReautenticarDialogComponent,
          ReautenticarData<T>,
          ReautenticarResultado<T>
        >(ReautenticarDialogComponent, {
          data,
          width: 'min(480px, 94vw)',
          disableClose: true,
        })
        .afterClosed(),
    );
  }
}

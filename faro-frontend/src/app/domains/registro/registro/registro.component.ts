import { Component, inject, OnInit, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { MatStepperModule } from '@angular/material/stepper';
import { firstValueFrom } from 'rxjs';

import { RUTAS } from '@core/constants/rutas';
import { leerErrorApi } from '@core/utils/aviso.util';
import { AuthService } from '@services/auth/auth.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';
import { PantallaService } from '@services/sistema/pantalla.service';
import { MarcaComponent } from '@shared/components/marca/marca.component';
import {
  CodigoRegimen,
  RegimenTributario,
} from '../../negocio/models/regimen.model';
import { RegimenService } from '../../negocio/services/regimen.service';
import { tasaComoPorcentaje } from '../../negocio/utils/tasa.util';
import { MetodoValuacion, SolicitudRegistro } from '../models/registro.model';
import { RegistroService } from '../services/registro.service';
import { errorDeClave } from '../utils/clave.util';
import { MesDeInicio, mesesDeInicio } from '../utils/meses-inicio.util';

export const AVISO_CUENTA_CREADA =
  'Su cuenta se creó; ingrese con su contraseña.';
export const AVISO_LIMITE_REGISTRO =
  'Demasiados intentos. Espere un rato e inténtelo de nuevo.';
export const AVISO_NEGOCIO_LISTO =
  'Su negocio está listo. Siguiente paso: cargue su catálogo y su inventario inicial.';

interface OpcionValuacion {
  codigo: MetodoValuacion;
  nombre: string;
  descripcion: string;
}

export const OPCIONES_VALUACION: readonly OpcionValuacion[] = [
  {
    codigo: 'PPP',
    nombre: 'Precio promedio ponderado (PPP)',
    descripcion:
      'Cada compra actualiza el costo promedio de lo que hay en stock. Es lo más simple de llevar.',
  },
  {
    codigo: 'PEPS',
    nombre: 'Primero en entrar, primero en salir (PEPS)',
    descripcion:
      'Lo más antiguo se vende primero y cada lote conserva su costo. Sirve si los precios de compra cambian mucho.',
  },
];

function clavesCoinciden(grupo: AbstractControl): ValidationErrors | null {
  return grupo.get('clave')?.value === grupo.get('confirmacion')?.value
    ? null
    : { clavesNoCoinciden: true };
}

/** Un teclado de celular suele dejar un espacio al final: el correo se valida recortado (el backend también lo recorta). */
function correoValido(control: AbstractControl): ValidationErrors | null {
  return Validators.email({
    value: String(control.value ?? '').trim(),
  } as AbstractControl);
}

function claveValida(control: AbstractControl): ValidationErrors | null {
  const error = errorDeClave(String(control.value ?? ''));
  return error ? { clave: error } : null;
}

/**
 * Registro autoservicio (V1a, `/registro`, público, spec §4): el dueño crea su negocio y su cuenta en cuatro
 * pasos. `POST /api/registro` responde 201 **sin sesión** (decisión 159); después se abre la sesión con
 * `POST /auth/login` y las mismas credenciales (una sola vez; la clave se descarta). Si ese login falla, **no
 * se reintenta el registro** (daría el 409 genérico): se lleva a `/login` con el correo escrito (A1 de V1).
 * El valuación y el mes de inicio no se pueden cambiar después (decisiones 8 y 59). El régimen y sus tasas
 * salen del catálogo del sistema (spec §5.1), no del frontend.
 */
@Component({
  selector: 'app-registro',
  imports: [
    MarcaComponent,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatRadioModule,
    MatSelectModule,
    MatStepperModule,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './registro.component.html',
  styleUrl: './registro.component.scss',
})
export class RegistroComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly aviso = inject(AvisoService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly msg = inject(MsgService);
  private readonly regimenService = inject(RegimenService);
  private readonly registro = inject(RegistroService);
  private readonly router = inject(Router);

  protected readonly celular = inject(PantallaService).celular;
  protected readonly rutaLogin = RUTAS.LOGIN;
  protected readonly valuaciones = OPCIONES_VALUACION;
  protected readonly meses: MesDeInicio[] = mesesDeInicio();
  protected readonly regimenes = signal<RegimenTributario[]>([]);
  protected readonly cargandoRegimenes = signal(true);
  protected readonly enviando = signal(false);
  protected readonly ocultarClave = signal(true);
  protected readonly tasa = tasaComoPorcentaje;

  protected readonly formNegocio = this.fb.group({
    nombre: ['', [Validators.required, Validators.maxLength(200)]],
    nit: ['', [Validators.pattern(/^\d{5,20}$/)]],
    metodoValuacion: this.fb.control<MetodoValuacion | null>(
      null,
      Validators.required,
    ),
    regimen: this.fb.control<CodigoRegimen | null>(null, Validators.required),
  });
  protected readonly formInicio = this.fb.group({
    fechaInicio: [this.meses[0].valor, Validators.required],
  });
  protected readonly formCuenta = this.fb.group(
    {
      nombre: ['', [Validators.required, Validators.maxLength(200)]],
      paterno: ['', [Validators.maxLength(100)]],
      materno: ['', [Validators.maxLength(100)]],
      correo: [
        '',
        [Validators.required, correoValido, Validators.maxLength(150)],
      ],
      clave: ['', [Validators.required, claveValida]],
      confirmacion: ['', [Validators.required]],
    },
    { validators: [clavesCoinciden] },
  );

  /** Lo que muestra el resumen (métodos, no `computed`: el valor de un control de formulario no es una señal). */
  protected regimenElegido(): RegimenTributario | null {
    const codigo = this.formNegocio.controls.regimen.value;
    return this.regimenes().find((r) => r.codigo === codigo) ?? null;
  }

  protected valuacionElegida(): OpcionValuacion | null {
    const codigo = this.formNegocio.controls.metodoValuacion.value;
    return this.valuaciones.find((v) => v.codigo === codigo) ?? null;
  }

  protected mesElegido(): MesDeInicio | null {
    const valor = this.formInicio.controls.fechaInicio.value;
    return this.meses.find((m) => m.valor === valor) ?? null;
  }

  /** El correo como lo verá el backend (sin espacios y en minúsculas). */
  protected correoNormalizado(): string {
    return this.formCuenta.controls.correo.value.trim().toLowerCase();
  }

  async ngOnInit(): Promise<void> {
    try {
      this.regimenes.set(await firstValueFrom(this.regimenService.catalogo()));
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo cargar la lista de regímenes');
    } finally {
      this.cargandoRegimenes.set(false);
    }
  }

  protected async crear(): Promise<void> {
    if (this.enviando()) return;
    if (
      this.formNegocio.invalid ||
      this.formInicio.invalid ||
      this.formCuenta.invalid
    ) {
      this.formNegocio.markAllAsTouched();
      this.formCuenta.markAllAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    const solicitud = this.armarSolicitud();
    this.enviando.set(true);
    try {
      try {
        await firstValueFrom(this.registro.registrar(solicitud));
      } catch (error) {
        this.alFallarElRegistro(error);
        return;
      }
      // El registro ya quedó hecho: de aquí en adelante nunca se vuelve a enviar (A1 de V1).
      await this.entrar(solicitud.dueno.correo, solicitud.dueno.clave);
    } finally {
      this.formCuenta.controls.clave.reset('');
      this.formCuenta.controls.confirmacion.reset('');
      this.enviando.set(false);
    }
  }

  private armarSolicitud(): SolicitudRegistro {
    const n = this.formNegocio.getRawValue();
    const c = this.formCuenta.getRawValue();
    const nit = n.nit.trim();
    const paterno = c.paterno.trim();
    const materno = c.materno.trim();
    return {
      negocio: {
        nombre: n.nombre.trim(),
        ...(nit && { nit }),
        metodoValuacion: n.metodoValuacion as MetodoValuacion,
        regimen: n.regimen as CodigoRegimen,
        fechaInicio: this.formInicio.controls.fechaInicio.value,
      },
      dueno: {
        nombre: c.nombre.trim(),
        ...(paterno && { paterno }),
        ...(materno && { materno }),
        correo: c.correo.trim().toLowerCase(),
        clave: c.clave,
      },
    };
  }

  private alFallarElRegistro(error: unknown): void {
    if (leerErrorApi(error).estadoHttp === 429) {
      this.aviso.error(AVISO_LIMITE_REGISTRO, 'No se pudo crear la cuenta');
      return;
    }
    this.aviso.errorApi(error, 'No se pudo crear la cuenta');
  }

  /** Abre la sesión con las credenciales recién escritas; si algo falla, al login con el correo. */
  private async entrar(correo: string, clave: string): Promise<void> {
    try {
      const respuesta = await firstValueFrom(this.auth.login(correo, clave));
      if (respuesta.estado === 'OK') {
        this.aviso.exito(AVISO_NEGOCIO_LISTO);
        await this.router.navigateByUrl(RUTAS.INICIO);
        return;
      }
      // Una respuesta sin sesión no se espera (el dueño nace sin 2FA): se descarta el estado a medias.
      this.auth.cerrarSesion();
    } catch {
      // Red, 429 o 401: la cuenta existe; se sigue por el login.
    }
    this.aviso.advertencia(AVISO_CUENTA_CREADA);
    // En el `state` y no en la URL: así el correo no queda en el historial ni en los logs (OWASP).
    await this.router.navigate([RUTAS.LOGIN], { state: { usuario: correo } });
  }
}

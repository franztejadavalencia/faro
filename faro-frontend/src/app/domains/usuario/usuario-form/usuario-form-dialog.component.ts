import {
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  firstValueFrom,
  of,
  Subject,
  switchMap,
} from 'rxjs';

import { leerErrorApi } from '@core/utils/aviso.util';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { MsgService } from '@services/sistema/msg.service';
import { ClaveTemporalComponent } from '@shared/components/clave-temporal/clave-temporal.component';
import { ComboboxComponent } from '@shared/components/combobox/combobox.component';
import { Rol } from '../../permiso/models/rol.model';
import { RolService } from '../../permiso/services/rol.service';
import {
  PersonaBuscada,
  TipoDocumento,
  Usuario,
} from '../models/usuario.model';
import { PersonaService } from '../services/persona.service';
import { UsuarioService } from '../services/usuario.service';
import {
  armarPersonaNueva,
  documentoCompleto,
} from '../utils/persona-nueva.util';

export interface UsuarioFormData {
  /** Con usuario, es la edición (rol y contacto); sin él, el alta. */
  usuario?: Usuario;
}

/** Mínimo de letras para buscar y espera tras la última tecla. */
export const MIN_LETRAS_BUSQUEDA = 2;
export const ESPERA_BUSQUEDA_MS = 300;

/** Mensaje del backend cuando el login ya lo usa alguien (decisión 105). */
const LOGIN_OCUPADO = /nombre de usuario no est[aá] disponible/i;

function personaCompleta(grupo: AbstractControl): ValidationErrors | null {
  const tipo = String(grupo.get('tipoDocumento')?.value ?? '');
  const documento = String(grupo.get('documento')?.value ?? '');
  return documentoCompleto(tipo, documento)
    ? null
    : { documentoIncompleto: true };
}

/**
 * Alta y edición de un usuario (F6a). En el alta, la persona se **busca** (combobox con búsqueda en el
 * servidor; una que ya tiene usuario sale deshabilitada) o se **crea en el mismo formulario**
 * (decisión 43); después, login, clave temporal y rol (nunca el fijo). La edición cambia el rol y el
 * contacto. Los errores de permisos (anti-escalada, jerarquía) los explica el backend y se muestran tal
 * cual. La clave temporal vive solo en el control del formulario.
 */
@Component({
  selector: 'app-usuario-form-dialog',
  imports: [
    ClaveTemporalComponent,
    ComboboxComponent,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
  ],
  templateUrl: './usuario-form-dialog.component.html',
  styleUrl: './usuario-form-dialog.component.scss',
})
export class UsuarioFormDialogComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialogRef = inject(
    MatDialogRef<UsuarioFormDialogComponent, boolean>,
  );
  private readonly msg = inject(MsgService);
  private readonly personas = inject(PersonaService);
  private readonly roles = inject(RolService);
  private readonly usuarios = inject(UsuarioService);
  private readonly busqueda = new Subject<string>();
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly data = inject<UsuarioFormData>(MAT_DIALOG_DATA);
  protected readonly editando = this.data.usuario;
  protected readonly modoPersona = signal<'existente' | 'nueva'>('existente');
  protected readonly resultados = signal<PersonaBuscada[]>([]);
  protected readonly personaElegida = signal<PersonaBuscada | null>(null);
  protected readonly rolesAsignables = signal<Rol[]>([]);
  protected readonly enviando = signal(false);
  protected readonly tiposDocumento: readonly TipoDocumento[] = [
    'CI',
    'NIT',
    'OTRO',
  ];

  /** Lo elegido va siempre entre las opciones, para que el campo pueda mostrarlo. */
  protected readonly opcionesPersona = computed(() => {
    const elegida = this.personaElegida();
    const lista = this.resultados();
    return elegida && !lista.some((p) => p.idPersona === elegida.idPersona)
      ? [elegida, ...lista]
      : lista;
  });

  protected readonly form = this.fb.group({
    idPersona: this.fb.control<number | null>(null),
    persona: this.fb.group(
      {
        nombre: ['', [Validators.maxLength(200)]],
        paterno: ['', [Validators.maxLength(100)]],
        materno: ['', [Validators.maxLength(100)]],
        tipoDocumento: ['' as TipoDocumento | ''],
        documento: ['', [Validators.maxLength(30)]],
        correo: ['', [Validators.email, Validators.maxLength(150)]],
        telefono: ['', [Validators.maxLength(30)]],
      },
      { validators: [personaCompleta] },
    ),
    usuario: [
      '',
      [
        Validators.required,
        Validators.maxLength(100),
        Validators.pattern(/^\S+$/),
      ],
    ],
    claveTemporal: ['', [Validators.required, Validators.minLength(8)]],
    idRolUsuario: this.fb.control<number | null>(null, Validators.required),
  });

  protected readonly nombrePersona = (p: PersonaBuscada): string => p.nombre;
  protected readonly idPersona = (p: PersonaBuscada): unknown => p.idPersona;
  protected readonly detallePersona = (p: PersonaBuscada): string =>
    [p.documento && `${p.tipoDocumento ?? ''} ${p.documento}`.trim(), p.correo]
      .filter(Boolean)
      .join(' · ');
  protected readonly motivoPersona = (p: PersonaBuscada): string | null =>
    p.tieneUsuario ? 'Ya tiene un usuario' : null;
  protected readonly nombreRol = (r: Rol): string => r.nombre;
  protected readonly idRol = (r: Rol): unknown => r.idRolUsuario;

  ngOnInit(): void {
    this.busqueda
      .pipe(
        debounceTime(ESPERA_BUSQUEDA_MS),
        distinctUntilChanged(),
        switchMap((q) =>
          q.trim().length < MIN_LETRAS_BUSQUEDA
            ? of<PersonaBuscada[]>([])
            : this.personas.buscar(q.trim()).pipe(
                catchError((error: unknown) => {
                  this.aviso.errorApi(error, 'No se pudo buscar');
                  return of<PersonaBuscada[]>([]);
                }),
              ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((lista) => this.resultados.set(lista));

    void this.cargarRoles();
    if (this.editando) this.prepararEdicion(this.editando);
    else this.aplicarModo('existente');
  }

  protected buscar(texto: string): void {
    this.busqueda.next(texto);
  }

  protected alElegirPersona(persona: PersonaBuscada | null): void {
    this.personaElegida.set(persona);
  }

  protected cambiarModo(modo: 'existente' | 'nueva'): void {
    this.aplicarModo(modo);
  }

  protected async cancelar(): Promise<void> {
    if (!this.form.dirty) {
      this.dialogRef.close(false);
      return;
    }
    const salir = await this.confirmacion.confirmar({
      titulo: this.msg.confirmTitle,
      mensaje: this.msg.confirmExit,
      textoAceptar: this.msg.okButton,
    });
    if (salir) this.dialogRef.close(false);
  }

  protected async guardar(): Promise<void> {
    if (this.enviando()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    const v = this.form.getRawValue();
    this.enviando.set(true);
    try {
      if (this.editando) {
        const { nombre, paterno, materno, correo, telefono } =
          armarPersonaNueva({
            ...v.persona,
            tipoDocumento: '',
            documento: '',
          });
        await firstValueFrom(
          this.usuarios.actualizar(this.editando.idUsuario, {
            idRolUsuario: v.idRolUsuario ?? undefined,
            persona: { nombre, paterno, materno, correo, telefono },
          }),
        );
      } else {
        await firstValueFrom(
          this.usuarios.crear({
            ...(this.modoPersona() === 'existente'
              ? { idPersona: v.idPersona ?? undefined }
              : { persona: armarPersonaNueva(v.persona) }),
            usuario: v.usuario.trim(),
            claveTemporal: v.claveTemporal,
            idRolUsuario: v.idRolUsuario as number,
          }),
        );
      }
      this.aviso.exito(this.editando ? this.msg.updated : this.msg.added);
      this.dialogRef.close(true);
    } catch (error) {
      this.alFallar(error);
    } finally {
      this.enviando.set(false);
    }
  }

  private alFallar(error: unknown): void {
    const { mensajes } = leerErrorApi(error);
    if (mensajes.some((m) => LOGIN_OCUPADO.test(m))) {
      this.form.controls.usuario.setErrors({ ocupado: true });
      this.form.controls.usuario.markAsTouched();
      return;
    }
    this.aviso.errorApi(
      error,
      this.editando
        ? 'No se pudo guardar el usuario'
        : 'No se pudo crear el usuario',
    );
  }

  private async cargarRoles(): Promise<void> {
    try {
      const todos = await firstValueFrom(this.roles.listar());
      this.rolesAsignables.set(todos.filter((r) => !r.esFijo));
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron cargar los roles');
    }
  }

  /** Alterna entre buscar una persona y crearla: cada modo activa solo lo suyo. */
  private aplicarModo(modo: 'existente' | 'nueva'): void {
    this.modoPersona.set(modo);
    const { idPersona, persona } = this.form.controls;
    if (modo === 'existente') {
      persona.disable();
      persona.reset();
      idPersona.enable();
      idPersona.setValidators(Validators.required);
    } else {
      idPersona.reset(null);
      this.personaElegida.set(null);
      idPersona.clearValidators();
      idPersona.disable();
      persona.enable();
      persona.controls.nombre.setValidators([
        Validators.required,
        Validators.maxLength(200),
      ]);
    }
    idPersona.updateValueAndValidity();
    persona.controls.nombre.updateValueAndValidity();
  }

  /** En la edición solo se tocan el rol y el contacto: sin persona a buscar, login ni clave. */
  private prepararEdicion(usuario: Usuario): void {
    const {
      idPersona,
      persona,
      usuario: login,
      claveTemporal,
      idRolUsuario,
    } = this.form.controls;
    idPersona.disable();
    login.disable();
    claveTemporal.disable();
    persona.controls.tipoDocumento.disable();
    persona.controls.documento.disable();
    persona.controls.nombre.setValidators([
      Validators.required,
      Validators.maxLength(200),
    ]);
    persona.patchValue({
      nombre: usuario.persona.nombre,
      paterno: usuario.persona.paterno ?? '',
      materno: usuario.persona.materno ?? '',
      correo: usuario.persona.correo ?? '',
      telefono: usuario.persona.telefono ?? '',
    });
    idRolUsuario.setValue(usuario.rol.idRolUsuario);
    this.form.markAsPristine();
  }
}

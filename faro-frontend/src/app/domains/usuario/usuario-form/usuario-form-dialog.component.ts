import { Component, inject, OnInit, signal } from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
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
import { firstValueFrom } from 'rxjs';

import { leerErrorApi } from '@core/utils/aviso.util';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { MsgService } from '@services/sistema/msg.service';
import { ClaveTemporalComponent } from '@shared/components/clave-temporal/clave-temporal.component';
import {
  ModoPersona,
  personaCompleta,
  PersonaSelectorComponent,
} from '@shared/components/persona-selector/persona-selector.component';
import { Rol } from '../../permiso/models/rol.model';
import { RolService } from '../../permiso/services/rol.service';
import {
  PersonaBuscada,
  TipoDocumento,
  Usuario,
} from '../models/usuario.model';
import { PersonaService } from '../services/persona.service';
import { UsuarioService } from '../services/usuario.service';
import { armarPersonaNueva } from '@shared/utils/persona-nueva.util';

export interface UsuarioFormData {
  /** Con usuario, es la edición (rol y contacto); sin él, el alta. */
  usuario?: Usuario;
}

/** Mensaje del backend cuando el login ya lo usa alguien (decisión 105). */
const LOGIN_OCUPADO = /nombre de usuario no est[aá] disponible/i;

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
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    PersonaSelectorComponent,
    ReactiveFormsModule,
  ],
  templateUrl: './usuario-form-dialog.component.html',
  styleUrl: './usuario-form-dialog.component.scss',
})
export class UsuarioFormDialogComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly dialogRef = inject(
    MatDialogRef<UsuarioFormDialogComponent, boolean>,
  );
  private readonly msg = inject(MsgService);
  private readonly personas = inject(PersonaService);
  private readonly roles = inject(RolService);
  private readonly usuarios = inject(UsuarioService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly data = inject<UsuarioFormData>(MAT_DIALOG_DATA);
  protected readonly editando = this.data.usuario;
  protected readonly modoPersona = signal<ModoPersona>('existente');
  protected readonly rolesAsignables = signal<Rol[]>([]);
  protected readonly enviando = signal(false);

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

  /** Búsqueda del selector compartido: una persona que ya tiene usuario no se puede elegir. */
  protected readonly buscarPersonas = (q: string) => this.personas.buscar(q);
  protected readonly motivoPersona = (p: PersonaBuscada): string | null =>
    p.tieneUsuario ? 'Ya tiene un usuario' : null;
  protected readonly nombreRol = (r: Rol): string => r.nombre;
  protected readonly idRol = (r: Rol): unknown => r.idRolUsuario;

  ngOnInit(): void {
    void this.cargarRoles();
    // En el alta, el selector de persona activa el modo «existente» al iniciarse.
    if (this.editando) this.prepararEdicion(this.editando);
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

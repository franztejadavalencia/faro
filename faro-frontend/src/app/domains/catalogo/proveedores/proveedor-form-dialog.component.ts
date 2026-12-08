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
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';

import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';
import {
  ModoPersona,
  personaCompleta,
  PersonaSelectorComponent,
} from '@shared/components/persona-selector/persona-selector.component';
import { TipoDocumento, TipoPersona } from '@shared/models/persona.model';
import { armarPersonaNueva } from '@shared/utils/persona-nueva.util';
import {
  ActualizarProveedor,
  CrearProveedor,
  PersonaParaProveedor,
  Proveedor,
} from '../models/proveedor.model';
import { ProveedorService } from '../services/proveedor.service';

export interface ProveedorFormData {
  /** Con proveedor, es la edición (notas y contacto); sin él, el alta. */
  proveedor?: Proveedor;
}

export const MOTIVO_YA_ES_PROVEEDOR = 'Ya es proveedor';
export const NOTAS_MAXIMO = 500;

/**
 * Alta y edición de un proveedor (V2b, spec §4.4, decisiones 43 y 184). En el alta, la persona se **busca**
 * (una que ya es proveedor activo sale deshabilitada) o se **crea en el mismo formulario**, natural o
 * jurídica (empresa, con su razón social); después, las notas. La edición cambia las notas y el contacto
 * (correo y teléfono, y la razón social de una empresa): el documento no cambia, y el nombre de una persona
 * natural no se edita aquí porque la API no trae sus apellidos por separado (cambiarlo desde aquí los
 * perdería). Una persona que también es usuario se edita en Usuarios (409 del backend).
 */
@Component({
  selector: 'app-proveedor-form-dialog',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    PersonaSelectorComponent,
    ReactiveFormsModule,
  ],
  templateUrl: './proveedor-form-dialog.component.html',
  styles: `
    .form-seccion {
      margin: 8px 0;
      font-size: 1rem;
      font-weight: 600;
    }
    .form-fila {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0 16px;
    }
    .form-resumen {
      margin: 0 0 16px;
      color: var(--mat-sys-on-surface-variant);
    }
    @media (max-width: 599px) {
      .form-fila {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ProveedorFormDialogComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly dialogRef = inject(
    MatDialogRef<ProveedorFormDialogComponent, Proveedor>,
  );
  private readonly msg = inject(MsgService);
  private readonly proveedores = inject(ProveedorService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly data = inject<ProveedorFormData>(MAT_DIALOG_DATA);
  protected readonly editando = this.data.proveedor;
  protected readonly modoPersona = signal<ModoPersona>('existente');
  protected readonly enviando = signal(false);
  protected readonly notasMaximo = NOTAS_MAXIMO;

  protected readonly form = this.fb.group({
    idPersona: this.fb.control<number | null>(null),
    persona: this.fb.group(
      {
        tipo: ['NATURAL' as TipoPersona],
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
    notas: ['', [Validators.maxLength(NOTAS_MAXIMO)]],
  });

  /** Búsqueda del selector compartido: una persona que ya es proveedor no se puede elegir. */
  protected readonly buscarPersonas = (q: string) =>
    this.proveedores.buscarPersonas(q);
  protected readonly motivoPersona = (
    p: PersonaParaProveedor,
  ): string | null => (p.esProveedor ? MOTIVO_YA_ES_PROVEEDOR : null);

  ngOnInit(): void {
    if (this.editando) this.prepararEdicion(this.editando);
  }

  protected async guardar(): Promise<void> {
    if (this.enviando()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    this.enviando.set(true);
    try {
      const proveedor = this.editando
        ? await firstValueFrom(
            this.proveedores.actualizar(
              this.editando.idProveedor,
              this.datosDeEdicion(this.editando),
            ),
          )
        : await firstValueFrom(this.proveedores.crear(this.datosDeAlta()));
      this.aviso.exito(this.editando ? this.msg.updated : this.msg.added);
      this.dialogRef.close(proveedor);
    } catch (error) {
      // 409: ya es proveedor activo, o es un usuario y sus datos se editan en Usuarios.
      this.aviso.errorApi(
        error,
        this.editando
          ? 'No se pudo guardar el proveedor'
          : 'No se pudo crear el proveedor',
      );
    } finally {
      this.enviando.set(false);
    }
  }

  private datosDeAlta(): CrearProveedor {
    const v = this.form.getRawValue();
    const notas = v.notas.trim();
    return {
      ...(this.modoPersona() === 'existente'
        ? { idPersona: v.idPersona ?? undefined }
        : { persona: armarPersonaNueva(v.persona) }),
      ...(notas && { notas }),
    };
  }

  /** Solo manda el contacto si cambió: así una persona que también es usuario no da 409 por tocar solo las notas. */
  private datosDeEdicion(proveedor: Proveedor): ActualizarProveedor {
    const v = this.form.getRawValue();
    const persona: NonNullable<ActualizarProveedor['persona']> = {};
    const nombre = v.persona.nombre.trim();
    const correo = v.persona.correo.trim();
    const telefono = v.persona.telefono.trim();
    if (proveedor.tipo === 'JURIDICA' && nombre !== proveedor.nombre) {
      persona.nombre = nombre;
    }
    if (correo && correo !== (proveedor.correo ?? '')) persona.correo = correo;
    if (telefono !== (proveedor.telefono ?? '')) persona.telefono = telefono;
    return {
      notas: v.notas.trim(),
      ...(Object.keys(persona).length > 0 && { persona }),
    };
  }

  /** En la edición solo se tocan las notas y el contacto; el documento, el tipo y el nombre de una natural no. */
  private prepararEdicion(proveedor: Proveedor): void {
    const { idPersona, persona } = this.form.controls;
    idPersona.disable();
    persona.controls.tipo.disable();
    persona.controls.paterno.disable();
    persona.controls.materno.disable();
    persona.controls.tipoDocumento.disable();
    persona.controls.documento.disable();
    if (proveedor.tipo === 'JURIDICA') {
      persona.controls.nombre.setValidators([
        Validators.required,
        Validators.maxLength(200),
      ]);
    } else {
      persona.controls.nombre.disable();
    }
    persona.patchValue({
      nombre: proveedor.nombre,
      correo: proveedor.correo ?? '',
      telefono: proveedor.telefono ?? '',
    });
    this.form.controls.notas.setValue(proveedor.notas ?? '');
    this.form.markAsPristine();
  }
}

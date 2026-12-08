import { Component, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { TipoDocumento } from '@shared/models/persona.model';

/**
 * Campos de una persona (V2b, extraídos del formulario de usuarios): tipo (solo si `permitirJuridica` y el
 * grupo trae el control `tipo`), nombre o razón social, apellidos (no para una jurídica), documento (tipo y número
 * juntos o ninguno), correo y teléfono. Trabaja sobre el `FormGroup` que le da quien lo usa.
 */
@Component({
  selector: 'app-persona-campos',
  imports: [
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
  ],
  templateUrl: './persona-campos.component.html',
  styleUrl: './persona-campos.component.scss',
})
export class PersonaCamposComponent {
  readonly grupo = input.required<FormGroup>();
  /** Muestra el selector Natural o Jurídica (el grupo debe traer el control `tipo`). */
  readonly permitirJuridica = input(false);

  protected readonly tiposDocumento: readonly TipoDocumento[] = [
    'CI',
    'NIT',
    'OTRO',
  ];

  protected campo(nombre: string): FormControl<string> {
    return this.grupo().get(nombre) as FormControl<string>;
  }

  protected esJuridica(): boolean {
    return this.permitirJuridica() && this.campo('tipo')?.value === 'JURIDICA';
  }

  /** Una jurídica no lleva apellidos: se borran los que hubieran quedado. */
  protected alCambiarTipo(): void {
    if (!this.esJuridica()) return;
    this.campo('paterno').setValue('');
    this.campo('materno').setValue('');
  }
}

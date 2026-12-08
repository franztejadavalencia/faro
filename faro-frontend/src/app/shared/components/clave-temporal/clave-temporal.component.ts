import { Clipboard } from '@angular/cdk/clipboard';
import { Component, inject, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';

import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';
import { generarClaveTemporal } from '../../utils/clave-temporal.util';

/**
 * Campo de la clave temporal de un usuario (alta y restablecer, F6a): mostrar/ocultar, **Generar**
 * (12 caracteres al azar, decisión 48 y A1 de F6) y copiar. El dueño también puede escribirla. La clave
 * vive solo en el control del formulario: no pasa por avisos ni logs y se descarta al cerrar el diálogo.
 */
@Component({
  selector: 'app-clave-temporal',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule,
    ReactiveFormsModule,
  ],
  templateUrl: './clave-temporal.component.html',
  styleUrl: './clave-temporal.component.scss',
})
export class ClaveTemporalComponent {
  private readonly aviso = inject(AvisoService);
  private readonly clipboard = inject(Clipboard);
  private readonly msg = inject(MsgService);

  readonly control = input.required<FormControl<string>>();
  readonly etiqueta = input('Clave temporal');

  protected readonly visible = signal(false);

  protected generar(): void {
    this.control().setValue(generarClaveTemporal());
    this.control().markAsDirty();
    this.visible.set(true);
  }

  protected copiar(): void {
    const clave = this.control().value;
    if (!clave) return;
    if (this.clipboard.copy(clave)) this.aviso.exito(this.msg.copied);
    else this.aviso.error(this.msg.errorCopy);
  }
}

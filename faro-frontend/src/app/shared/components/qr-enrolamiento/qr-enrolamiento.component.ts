import { Clipboard } from '@angular/cdk/clipboard';
import { Component, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';

/**
 * QR para enrolar una app autenticadora, con la clave a mano por si no se puede escanear (F5; F6
 * lo reutiliza en la 2FA del dueño). Presentacional: recibe el QR (PNG en data URL) y la clave
 * manual; no los guarda ni los registra en ningún lado (A2 de F5).
 */
@Component({
  selector: 'app-qr-enrolamiento',
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './qr-enrolamiento.component.html',
  styleUrl: './qr-enrolamiento.component.scss',
})
export class QrEnrolamientoComponent {
  private readonly aviso = inject(AvisoService);
  private readonly clipboard = inject(Clipboard);
  private readonly msg = inject(MsgService);

  readonly qr = input.required<string>();
  /** El secreto en grupos de 4, como lo entrega la API. */
  readonly claveManual = input.required<string>();

  protected readonly claveVisible = signal(false);

  protected copiarClave(): void {
    // Sin los espacios: las apps aceptan la clave pegada de corrido.
    const copiado = this.clipboard.copy(this.claveManual().replace(/\s/g, ''));
    if (copiado) this.aviso.exito(this.msg.copied);
    else this.aviso.error(this.msg.errorCopy);
  }
}

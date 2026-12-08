import { Clipboard } from '@angular/cdk/clipboard';
import {
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';

import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';

/** Nombre del archivo descargado: sin el usuario (A2 de F5). */
export const NOMBRE_ARCHIVO_CODIGOS = 'faro-codigos-respaldo.txt';

/**
 * Códigos de respaldo de la 2FA, que se muestran **una sola vez** (decisión 96): copiar todos,
 * descargar `.txt` y una casilla «Guardé mis códigos» (F5, respuesta 2). Mientras la casilla no
 * esté marcada, el navegador pide confirmar antes de recargar o cerrar la pestaña; el aviso se
 * quita al confirmar y al destruir el componente. Presentacional: F6 lo reutiliza.
 */
@Component({
  selector: 'app-codigos-respaldo',
  imports: [MatButtonModule, MatCheckboxModule, MatIconModule],
  templateUrl: './codigos-respaldo.component.html',
  styleUrl: './codigos-respaldo.component.scss',
})
export class CodigosRespaldoComponent {
  private readonly aviso = inject(AvisoService);
  private readonly clipboard = inject(Clipboard);
  private readonly msg = inject(MsgService);

  readonly codigos = input.required<string[]>();
  /** `true` cuando la persona confirma que guardó los códigos; `false` si lo desmarca. */
  readonly confirmado = output<boolean>();

  protected readonly guardados = signal(false);

  private readonly alSalir = (evento: BeforeUnloadEvent): void =>
    evento.preventDefault();

  constructor() {
    window.addEventListener('beforeunload', this.alSalir);
    inject(DestroyRef).onDestroy(() =>
      window.removeEventListener('beforeunload', this.alSalir),
    );
  }

  protected alternarGuardados(marcado: boolean): void {
    this.guardados.set(marcado);
    if (marcado) window.removeEventListener('beforeunload', this.alSalir);
    else window.addEventListener('beforeunload', this.alSalir);
    this.confirmado.emit(marcado);
  }

  protected copiarTodos(): void {
    const copiado = this.clipboard.copy(this.codigos().join('\n'));
    if (copiado) this.aviso.exito(this.msg.copied);
    else this.aviso.error(this.msg.errorCopy);
  }

  protected descargar(): void {
    const texto = [
      'FARO - Códigos de respaldo (cada uno sirve una sola vez)',
      '',
      ...this.codigos(),
      '',
    ].join('\n');
    const url = URL.createObjectURL(
      new Blob([texto], { type: 'text/plain;charset=utf-8' }),
    );
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = NOMBRE_ARCHIVO_CODIGOS;
    enlace.click();
    URL.revokeObjectURL(url);
  }
}

import { Clipboard } from '@angular/cdk/clipboard';
import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import {
  DestroyRef,
  inject,
  Injectable,
  InjectionToken,
  Injector,
  signal,
  Type,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  leerErrorApi,
  numeroCorto,
  textoParaCopiar,
  tituloPorMetodo,
} from '@core/utils/aviso.util';
import { Aviso, AvisoTipo } from '@models/sistema/aviso.model';
import { SessionService } from '@services/auth/session.service';

/**
 * Componente que dibuja los avisos en el overlay. Lo da `provideAvisos()` (en el archivo del
 * componente), así el servicio no importa el componente. Sin él (specs del servicio) no se dibuja.
 */
export const COMPONENTE_AVISOS = new InjectionToken<Type<unknown>>(
  'COMPONENTE_AVISOS',
);

/** Duración en ms de cada tipo; el error no se cierra solo (decisión 116). */
export const VIDA: Record<AvisoTipo, number | null> = {
  exito: 5000,
  info: 5000,
  advertencia: 8000,
  error: null,
};
/** Un aviso idéntico (tipo, título y textos) dentro de este tiempo no se repite. */
export const VENTANA_REPETIDO_MS = 2000;
/** Avisos visibles a la vez (decisión 124). */
export const MAXIMO_AVISOS = 5;
/** Por encima de los diálogos de Material (sus overlays usan 1000). */
const Z_INDEX_AVISOS = '1100';

interface Temporizador {
  restante: number;
  inicio: number;
  id: ReturnType<typeof setTimeout> | null;
}

/**
 * Único punto de entrada de los avisos (decisión 116; API de SIAP-Dev, SPEC-44 D2): ninguna
 * pantalla usa otra herramienta. Los apila y los dibuja con `AvisosComponent` sobre CDK Overlay
 * (no `MatSnackBar`, que muestra uno a la vez). Sin historial (decisión 118).
 */
@Injectable({ providedIn: 'root' })
export class AvisoService {
  private readonly portapapeles = inject(Clipboard);
  private readonly router = inject(Router);
  private readonly sessionService = inject(SessionService);
  private readonly overlay = inject(Overlay);
  private readonly injector = inject(Injector);
  private readonly componente = inject(COMPONENTE_AVISOS, { optional: true });

  private readonly lista = signal<Aviso[]>([]);
  private readonly recientes = new Map<string, number>();
  private readonly temporizadores = new Map<string, Temporizador>();
  private overlayRef: OverlayRef | null = null;

  /** Avisos visibles, el más antiguo primero. */
  readonly avisos = this.lista.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const t of this.temporizadores.values())
        if (t.id !== null) clearTimeout(t.id);
      this.overlayRef?.dispose();
    });
  }

  exito(texto: string): void {
    this.publicar('exito', '', [texto]);
  }

  info(texto: string): void {
    this.publicar('info', '', [texto]);
  }

  advertencia(texto: string): void {
    this.publicar('advertencia', '', [texto]);
  }

  /** Error propio de la pantalla (sin pedido a la API). Fijo hasta cerrarlo. */
  error(texto: string, titulo = ''): void {
    this.publicar('error', titulo, [texto]);
  }

  /**
   * Error de un pedido. `operacion` es el título ("No se pudo guardar el producto"); sin él, sale
   * del método del pedido cuando el backend lo informa.
   */
  errorApi(error: unknown, operacion?: string): void {
    const leido = leerErrorApi(error);
    const titulo = leido.sinConexion
      ? ''
      : (operacion ?? (leido.metodo ? tituloPorMetodo(leido.metodo) : ''));
    this.publicar('error', titulo, leido.mensajes, {
      operacion: leido.operacion,
      estadoHttp: leido.estadoHttp,
      idSolicitud: leido.idSolicitud,
    });
  }

  /** Copia el texto completo del aviso (`Clipboard` de CDK: funciona también en HTTP). */
  copiar(aviso: Aviso): void {
    const usuario = this.sessionService.usuario();
    const ok = this.portapapeles.copy(
      textoParaCopiar(aviso, {
        usuario: usuario?.nombre,
        negocio: usuario?.negocio?.nombre,
      }),
    );
    if (ok) this.exito('Copiado al portapapeles');
    else
      this.error(
        'No se pudo copiar. Seleccione el texto del aviso y cópielo a mano.',
      );
  }

  /** Los 8 primeros caracteres del Nº de solicitud. */
  numeroCorto(idSolicitud?: string): string | undefined {
    return numeroCorto(idSolicitud);
  }

  cerrar(id: string): void {
    const t = this.temporizadores.get(id);
    if (t?.id != null) clearTimeout(t.id);
    this.temporizadores.delete(id);
    this.lista.update((avisos) => avisos.filter((a) => a.id !== id));
  }

  /** Con el mouse encima o el foco dentro, el aviso no se cierra (WCAG 2.2.1). */
  pausar(id: string): void {
    const t = this.temporizadores.get(id);
    if (!t || t.id === null) return;
    clearTimeout(t.id);
    t.id = null;
    t.restante = Math.max(0, t.restante - (Date.now() - t.inicio));
  }

  reanudar(id: string): void {
    const t = this.temporizadores.get(id);
    if (!t || t.id !== null) return;
    t.inicio = Date.now();
    t.id = setTimeout(() => this.cerrar(id), t.restante);
  }

  private publicar(
    tipo: AvisoTipo,
    titulo: string,
    mensajes: string[],
    extra: Pick<Aviso, 'operacion' | 'estadoHttp' | 'idSolicitud'> = {},
  ): void {
    const ahora = Date.now();
    if (this.esRepetido(`${tipo}|${titulo}|${mensajes.join('|')}`, ahora))
      return;

    const aviso: Aviso = {
      id: `${ahora}-${Math.random().toString(36).slice(2, 8)}`,
      fecha: new Date(ahora).toISOString(),
      tipo,
      titulo,
      mensajes,
      pantalla: (this.router.url ?? '').split(/[?#]/, 1)[0],
      ...extra,
    };
    this.hacerLugar();
    this.lista.update((avisos) => [...avisos, aviso]);
    const vida = VIDA[tipo];
    if (vida !== null) {
      this.temporizadores.set(aviso.id, {
        restante: vida,
        inicio: ahora,
        id: setTimeout(() => this.cerrar(aviso.id), vida),
      });
    }
    this.asegurarOverlay();
  }

  private esRepetido(clave: string, ahora: number): boolean {
    for (const [k, t] of this.recientes) {
      if (ahora - t >= VENTANA_REPETIDO_MS) this.recientes.delete(k);
    }
    if (this.recientes.has(clave)) return true;
    this.recientes.set(clave, ahora);
    return false;
  }

  /** Con el tope lleno sale el más antiguo que no sea error; si todos lo son, el más antiguo. */
  private hacerLugar(): void {
    const avisos = this.lista();
    if (avisos.length < MAXIMO_AVISOS) return;
    const salir = avisos.find((a) => a.tipo !== 'error') ?? avisos[0];
    this.cerrar(salir.id);
  }

  private asegurarOverlay(): void {
    if (this.overlayRef || !this.componente) return;
    this.overlayRef = this.overlay.create({
      positionStrategy: this.overlay.position().global().bottom('0').right('0'),
      panelClass: 'faro-avisos-panel',
    });
    this.overlayRef.hostElement.style.zIndex = Z_INDEX_AVISOS;
    this.overlayRef.attach(
      new ComponentPortal(this.componente, null, this.injector),
    );
    // El panel no recibe clics: solo cada aviso (pointer-events en el componente). Va después de
    // `attach`, que reinicia el pointer-events del panel.
    this.overlayRef.overlayElement.style.pointerEvents = 'none';
  }
}

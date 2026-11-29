import {
  computed,
  DestroyRef,
  inject,
  Injectable,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { RUTAS } from '@core/constants/rutas';
import {
  RespuestaSesion,
  Sesion,
  SesionActual,
} from '@models/auth/sesion.model';
import { PantallaService } from '@services/sistema/pantalla.service';
import { ACCION } from '@shared/constants/accion';

/** Toda la sesión en una sola clave (decisión 122): el evento `storage` llega una vez. */
export const CLAVE_SESION = 'faro.sesion';
export const CLAVE_SIDEBAR = 'faro.sidebarAbierto';

function leerSesion(): Sesion | null {
  const crudo = localStorage.getItem(CLAVE_SESION);
  if (!crudo) return null;
  try {
    const sesion = JSON.parse(crudo) as Partial<Sesion> | null;
    if (
      sesion &&
      typeof sesion.token === 'string' &&
      sesion.usuario &&
      Array.isArray(sesion.menu) &&
      Array.isArray(sesion.permisos)
    ) {
      return sesion as Sesion;
    }
  } catch {
    // Valor dañado: se descarta abajo.
  }
  localStorage.removeItem(CLAVE_SESION);
  return null;
}

/**
 * Sesión del navegador (decisión 47): `localStorage`, compartida por las pestañas. Si otra
 * pestaña cierra la sesión, esta va al login; si otra inicia la de otro usuario, esta recarga la
 * sesión y vuelve al inicio (decisión 122). Reescrito desde el `SessionService` de SIAP-Dev, que
 * usa `sessionStorage` por pestaña.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly router = inject(Router);
  private readonly pantalla = inject(PantallaService);
  private readonly sesionSignal = signal<Sesion | null>(leerSesion());

  readonly sesion = this.sesionSignal.asReadonly();
  readonly usuario = computed(() => this.sesionSignal()?.usuario ?? null);
  readonly menu = computed(() => this.sesionSignal()?.menu ?? []);
  readonly permisos = computed(() => this.sesionSignal()?.permisos ?? []);
  readonly debeCambiarClave = computed(
    () => this.usuario()?.debeCambiarClave ?? false,
  );
  /** Preferencia del menú en pantalla ancha: la única que se guarda en `localStorage`. */
  readonly sidebarAbiertoSignal = signal<boolean>(
    localStorage.getItem(CLAVE_SIDEBAR) !== 'false',
  );
  /** Menú en pantalla angosta (va sobre el contenido): solo en memoria, nace cerrado. */
  private readonly menuAngostoSignal = signal(false);
  /** Lo que se ve ahora: el menú de la pantalla angosta o la preferencia de la ancha. */
  readonly sidebarVisible = computed(() =>
    this.pantalla.angosta()
      ? this.menuAngostoSignal()
      : this.sidebarAbiertoSignal(),
  );

  /** `modulo|opcion` de los permisos activos. */
  private readonly paresPermiso = computed(
    () => new Set(this.permisos().map((p) => `${p.modulo}|${p.opcion}`)),
  );

  constructor() {
    const alCambiar = (evento: StorageEvent) =>
      this.alCambiarEnOtraPestana(evento);
    window.addEventListener('storage', alCambiar);
    inject(DestroyRef).onDestroy(() =>
      window.removeEventListener('storage', alCambiar),
    );
  }

  /** Guarda la sesión del login, del cambio de clave o de la 2FA. */
  guardar(respuesta: RespuestaSesion): void {
    const { token, usuario, menu, permisos } = respuesta;
    this.escribir({ token, usuario, menu, permisos });
  }

  /**
   * Cambia usuario, menú y permisos (`GET /auth/sesion`); con `token`, también el token (la 2FA
   * del dueño responde una sesión nueva). Sin sesión no hace nada.
   */
  actualizar(actual: SesionActual, token?: string): void {
    const previa = this.sesionSignal();
    if (!previa) return;
    this.escribir({
      token: token ?? previa.token,
      usuario: actual.usuario,
      menu: actual.menu,
      permisos: actual.permisos,
    });
  }

  /** Cierra la sesión en todas las pestañas. Conserva las preferencias (sidebar). */
  limpiar(): void {
    localStorage.removeItem(CLAVE_SESION);
    this.sesionSignal.set(null);
  }

  getToken(): string | null {
    return this.sesionSignal()?.token ?? null;
  }

  hasToken(): boolean {
    return !!this.getToken();
  }

  /*******************************************
   *  Permisos módulos / opciones (códigos de `MODULOS` y `ACCION`)
   */
  tieneOpcionModuloSistema(modulo: string, opcion: string): boolean {
    return this.paresPermiso().has(`${modulo}|${opcion}`);
  }

  puedeVer(modulo: string): boolean {
    return this.tieneOpcionModuloSistema(modulo, ACCION.VER);
  }

  puedeCrear(modulo: string): boolean {
    return this.tieneOpcionModuloSistema(modulo, ACCION.CREAR);
  }

  puedeEditar(modulo: string): boolean {
    return this.tieneOpcionModuloSistema(modulo, ACCION.EDITAR);
  }

  puedeEliminar(modulo: string): boolean {
    return this.tieneOpcionModuloSistema(modulo, ACCION.ELIMINAR);
  }

  puedeAnular(modulo: string): boolean {
    return this.tieneOpcionModuloSistema(modulo, ACCION.ANULAR);
  }

  puedeVerCostos(modulo: string): boolean {
    return this.tieneOpcionModuloSistema(modulo, ACCION.VER_COSTOS);
  }

  /*******************************************
   *  Sidebar. En pantalla angosta abrir y cerrar solo cambia la memoria (A5 de F4): no pisa la
   *  preferencia de la pantalla ancha.
   */
  toggleSidebar(): void {
    this.fijarSidebar(!this.sidebarVisible());
  }

  mostrarSidebar(): void {
    this.fijarSidebar(true);
  }

  ocultarSidebar(): void {
    this.fijarSidebar(false);
  }

  /** Al elegir una opción del menú: en pantalla angosta tapa el contenido, así que se cierra. */
  ocultarSidebarSiAngosta(): void {
    if (this.pantalla.angosta()) this.menuAngostoSignal.set(false);
  }

  private fijarSidebar(abierto: boolean): void {
    if (this.pantalla.angosta()) {
      this.menuAngostoSignal.set(abierto);
      return;
    }
    localStorage.setItem(CLAVE_SIDEBAR, String(abierto));
    this.sidebarAbiertoSignal.set(abierto);
  }

  private escribir(sesion: Sesion): void {
    localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
    this.sesionSignal.set(sesion);
  }

  /** El evento `storage` solo llega a las **otras** pestañas del mismo origen. */
  private alCambiarEnOtraPestana(evento: StorageEvent): void {
    if (evento.storageArea !== localStorage) return;
    // `key === null`: otra pestaña llamó a `localStorage.clear()`.
    if (evento.key !== CLAVE_SESION && evento.key !== null) return;
    const previa = this.sesionSignal();
    const nueva = leerSesion();
    this.sesionSignal.set(nueva);
    if (!nueva) {
      if (previa) void this.router.navigate([RUTAS.LOGIN]);
      return;
    }
    // Otro usuario: no deja a la vista datos del anterior.
    if (previa?.usuario.id !== nueva.usuario.id) {
      void this.router.navigate([RUTAS.INICIO]);
    }
  }
}

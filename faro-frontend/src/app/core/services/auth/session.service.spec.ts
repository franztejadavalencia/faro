import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { PantallaService } from '@services/sistema/pantalla.service';
import { respuestaSesion } from '../../../../testing/sesion-prueba';
import { CLAVE_SESION, CLAVE_SIDEBAR, SessionService } from './session.service';

describe('SessionService', () => {
  let navigate: jasmine.Spy;
  let angosta: ReturnType<typeof signal<boolean>>;

  function crear(): SessionService {
    navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    angosta = signal(false);
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { navigate } },
        { provide: PantallaService, useValue: { angosta } },
      ],
    });
    return TestBed.inject(SessionService);
  }

  /** Lo que ve esta pestaña cuando otra escribe en `localStorage`. */
  function otraPestana(valor: string | null): void {
    if (valor === null) localStorage.removeItem(CLAVE_SESION);
    else localStorage.setItem(CLAVE_SESION, valor);
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: CLAVE_SESION,
        newValue: valor,
        storageArea: localStorage,
      }),
    );
  }

  beforeEach(() => {
    localStorage.removeItem(CLAVE_SESION);
    localStorage.removeItem(CLAVE_SIDEBAR);
  });
  afterEach(() => {
    localStorage.removeItem(CLAVE_SESION);
    localStorage.removeItem(CLAVE_SIDEBAR);
  });

  it('guarda la sesión en una sola clave de localStorage, sin el estado', () => {
    const s = crear();
    s.guardar(respuestaSesion());
    const guardada = JSON.parse(localStorage.getItem(CLAVE_SESION) ?? 'null');
    expect(Object.keys(guardada).sort()).toEqual([
      'menu',
      'permisos',
      'token',
      'usuario',
    ]);
    expect(s.getToken()).toBe('token-1');
    expect(s.hasToken()).toBeTrue();
    expect(s.usuario()?.nombre).toBe('Ana Pérez');
    expect(s.menu().length).toBe(1);
  });

  it('lee la sesión guardada al crearse (otra pestaña o recarga)', () => {
    localStorage.setItem(
      CLAVE_SESION,
      JSON.stringify(respuestaSesion({ idUsuario: 7 })),
    );
    expect(crear().usuario()?.id).toBe(7);
  });

  it('descarta un valor dañado', () => {
    localStorage.setItem(CLAVE_SESION, '{no es json');
    const s = crear();
    expect(s.hasToken()).toBeFalse();
    expect(localStorage.getItem(CLAVE_SESION)).toBeNull();
  });

  it('permisos: ver con «ver»; otra opción del mismo módulo no alcanza', () => {
    const s = crear();
    s.guardar(respuestaSesion());
    expect(s.puedeVer('productos')).toBeTrue();
    expect(s.puedeCrear('productos')).toBeTrue();
    expect(s.puedeEditar('productos')).toBeFalse();
    expect(s.puedeVer('ventas')).toBeFalse();
    expect(s.puedeAnular('ventas')).toBeTrue();
    expect(s.puedeVerCostos('productos')).toBeFalse();
  });

  it('debeCambiarClave sale del usuario de la sesión', () => {
    const s = crear();
    expect(s.debeCambiarClave()).toBeFalse();
    s.guardar(respuestaSesion({ debeCambiarClave: true }));
    expect(s.debeCambiarClave()).toBeTrue();
  });

  it('actualizar cambia menú y permisos y conserva el token; sin sesión no hace nada', () => {
    const s = crear();
    const { usuario } = respuestaSesion();
    s.actualizar({ usuario, menu: [], permisos: [] });
    expect(s.hasToken()).toBeFalse();
    s.guardar(respuestaSesion());
    s.actualizar({
      usuario,
      menu: [],
      permisos: [{ modulo: 'ventas', opcion: 'ver' }],
    });
    expect(s.getToken()).toBe('token-1');
    expect(s.puedeVer('productos')).toBeFalse();
    expect(s.puedeVer('ventas')).toBeTrue();
    s.actualizar({ usuario, menu: [], permisos: [] }, 'token-nuevo');
    expect(s.getToken()).toBe('token-nuevo');
  });

  it('limpiar borra la sesión y conserva el sidebar', () => {
    const s = crear();
    s.guardar(respuestaSesion());
    s.ocultarSidebar();
    s.limpiar();
    expect(s.hasToken()).toBeFalse();
    expect(s.permisos()).toEqual([]);
    expect(localStorage.getItem(CLAVE_SESION)).toBeNull();
    expect(localStorage.getItem(CLAVE_SIDEBAR)).toBe('false');
  });

  it('otra pestaña cierra la sesión: esta la limpia y va a /login', () => {
    const s = crear();
    s.guardar(respuestaSesion());
    otraPestana(null);
    expect(s.hasToken()).toBeFalse();
    expect(navigate).toHaveBeenCalledOnceWith(['/login']);
  });

  it('otra pestaña entra con otro usuario: esta recarga la sesión y va al inicio', () => {
    const s = crear();
    s.guardar(respuestaSesion({ idUsuario: 1 }));
    otraPestana(JSON.stringify(respuestaSesion({ idUsuario: 2 })));
    expect(s.usuario()?.id).toBe(2);
    expect(s.getToken()).toBe('token-2');
    expect(navigate).toHaveBeenCalledOnceWith(['/']);
  });

  it('otra pestaña refresca la sesión del mismo usuario: recarga sin navegar', () => {
    const s = crear();
    s.guardar(respuestaSesion({ idUsuario: 1 }));
    otraPestana(
      JSON.stringify(respuestaSesion({ idUsuario: 1, permisos: [] })),
    );
    expect(s.permisos()).toEqual([]);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('otra pestaña cambia otra clave: no toca la sesión', () => {
    const s = crear();
    s.guardar(respuestaSesion());
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: CLAVE_SIDEBAR,
        newValue: 'false',
        storageArea: localStorage,
      }),
    );
    expect(s.hasToken()).toBeTrue();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('sidebar: abierto por defecto y respeta la elección guardada', () => {
    let s = crear();
    expect(s.sidebarAbiertoSignal()).toBeTrue();
    s.toggleSidebar();
    expect(s.sidebarAbiertoSignal()).toBeFalse();
    TestBed.resetTestingModule();
    s = crear();
    expect(s.sidebarAbiertoSignal()).toBeFalse();
    s.mostrarSidebar();
    expect(localStorage.getItem(CLAVE_SIDEBAR)).toBe('true');
  });

  it('sidebar en pantalla angosta: nace cerrado, se abre y se cierra sin tocar la preferencia', () => {
    const s = crear();
    angosta.set(true);
    expect(s.sidebarVisible()).toBeFalse();
    s.toggleSidebar();
    expect(s.sidebarVisible()).toBeTrue();
    s.ocultarSidebarSiAngosta();
    expect(s.sidebarVisible()).toBeFalse();
    s.mostrarSidebar();
    s.ocultarSidebar();
    expect(localStorage.getItem(CLAVE_SIDEBAR)).toBeNull();
    // La preferencia de la pantalla ancha sigue como estaba.
    angosta.set(false);
    expect(s.sidebarVisible()).toBeTrue();
  });

  it('sidebar en pantalla ancha: elegir una opción no cierra el menú', () => {
    const s = crear();
    s.ocultarSidebarSiAngosta();
    expect(s.sidebarVisible()).toBeTrue();
  });
});

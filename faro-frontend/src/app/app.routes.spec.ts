import { Location } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, Routes } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { respuestaSesion } from '../testing/sesion-prueba';
import { CLAVE_SESION, SessionService } from '@services/auth/session.service';
import { routes } from './app.routes';

@Component({ template: '' })
class Vacio {}

/** Las rutas reales con los componentes cambiados por uno vacío: solo se prueban los guards. */
function rutasDePrueba(): Routes {
  const sinComponente = (r: Routes[number]): Routes[number] => {
    const { children, ...resto } = r;
    delete resto.loadComponent;
    // El guard de cambios sin enviar se prueba aparte: aquí no hay un componente real.
    delete resto.canDeactivate;
    return {
      ...resto,
      component: Vacio,
      ...(children ? { children: children.map(sinComponente) } : {}),
    };
  };
  return routes.map(sinComponente);
}

describe('app.routes', () => {
  beforeEach(() => {
    localStorage.removeItem(CLAVE_SESION);
    TestBed.configureTestingModule({
      providers: [provideRouter(rutasDePrueba())],
    });
  });
  afterEach(() => localStorage.removeItem(CLAVE_SESION));

  const abrirSesion = (debeCambiarClave = false) =>
    TestBed.inject(SessionService).guardar(
      respuestaSesion({ debeCambiarClave }),
    );
  const ir = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    return TestBed.inject(Location).path();
  };

  it('sin sesión, una pantalla interna lleva al login recordando la dirección', async () => {
    expect(await ir('/productos')).toBe('/login?volverA=%2Fproductos');
  });

  it('sin sesión, el login se abre', async () => {
    expect(await ir('/login')).toBe('/login');
  });

  it('con sesión, el login lleva al inicio', async () => {
    abrirSesion();
    expect(await ir('/login')).toBe('');
  });

  it('con sesión, el inicio, cambiar contraseña y acceso denegado se abren', async () => {
    abrirSesion();
    expect(await ir('/')).toBe('');
    expect(await ir('/cambiar-contrasena')).toBe('/cambiar-contrasena');
    expect(await ir('/acceso-denegado')).toBe('/acceso-denegado');
  });

  it('sin el permiso de plataforma, sus pantallas llevan a acceso denegado', async () => {
    abrirSesion();
    expect(await ir('/plataforma/negocios')).toBe('/acceso-denegado');
    expect(await ir('/plataforma/bitacora')).toBe('/acceso-denegado');
  });

  it('con el permiso, las pantallas de plataforma se abren', async () => {
    TestBed.inject(SessionService).guardar({
      ...respuestaSesion(),
      permisos: [
        { modulo: 'negocios', opcion: 'ver' },
        { modulo: 'bitacora_plataforma', opcion: 'ver' },
      ],
    });
    expect(await ir('/plataforma/negocios')).toBe('/plataforma/negocios');
    expect(await ir('/plataforma/bitacora')).toBe('/plataforma/bitacora');
  });

  it('una dirección sin pantalla cae en el comodín dentro del layout, sin redirigir', async () => {
    abrirSesion();
    expect(await ir('/no-existe')).toBe('/no-existe');
  });

  it('con clave temporal, todo lleva a cambiar contraseña', async () => {
    abrirSesion(true);
    expect(await ir('/')).toBe('/cambiar-contrasena');
    expect(await ir('/no-existe')).toBe('/cambiar-contrasena');
    expect(await ir('/acceso-denegado')).toBe('/cambiar-contrasena');
  });

  it('cierra la sesión en otra pestaña: esta va al login una sola vez (A2)', async () => {
    abrirSesion();
    const harness = await RouterTestingHarness.create('/');
    const navegaciones: string[] = [];
    TestBed.inject(Router).events.subscribe((e) => {
      if (e.constructor.name === 'NavigationStart') navegaciones.push('inicio');
    });
    localStorage.removeItem(CLAVE_SESION);
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: CLAVE_SESION,
        newValue: null,
        storageArea: localStorage,
      }),
    );
    await harness.fixture.whenStable();
    expect(TestBed.inject(Location).path()).toBe('/login');
    expect(navegaciones.length).toBe(1);
  });
});

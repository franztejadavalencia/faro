import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { provideSinAnimaciones } from '../../testing/sin-animaciones';
import { respuestaSesion } from '../../testing/sesion-prueba';
import { AuthService } from '@services/auth/auth.service';
import { SessionService } from '@services/auth/session.service';
import { PantallaService } from '@services/sistema/pantalla.service';
import { LayoutComponent } from './layout.component';

describe('LayoutComponent', () => {
  let cerrarSesion: jasmine.Spy;
  let celular: ReturnType<typeof signal<boolean>>;

  function crear(debeCambiarClave = false) {
    cerrarSesion = jasmine.createSpy('cerrarSesion');
    celular = signal(false);
    const { usuario, menu } = respuestaSesion({ debeCambiarClave });
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        { provide: AuthService, useValue: { cerrarSesion } },
        {
          provide: PantallaService,
          useValue: { angosta: signal(false), celular },
        },
        {
          provide: SessionService,
          useValue: {
            usuario: signal(usuario),
            menu: signal(menu),
            debeCambiarClave: signal(debeCambiarClave),
            sidebarVisible: signal(true),
            ocultarSidebar: () => undefined,
            toggleSidebar: () => undefined,
            ocultarSidebarSiAngosta: () => undefined,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(LayoutComponent);
    fixture.detectChanges();
    return fixture;
  }

  const el = (f: ReturnType<typeof crear>) => f.nativeElement as HTMLElement;

  it('muestra el menú, el negocio y el usuario', () => {
    const e = el(crear());
    expect(e.querySelector('app-sidebar')).not.toBeNull();
    expect(e.querySelector('app-header')?.textContent).toContain('Tienda Ana');
    expect(e.querySelector('.navbar-usuario')?.textContent).toContain(
      'Ana Pérez',
    );
  });

  it('con clave temporal va reducido: sin menú ni botón de menú, pero con «Cerrar sesión»', () => {
    const e = el(crear(true));
    expect(e.querySelector('app-sidebar')).toBeNull();
    expect(e.querySelector('button[aria-label="Menú"]')).toBeNull();
    expect(e.querySelector('app-marca')).not.toBeNull();
    expect(e.textContent).toContain('Cerrar sesión');
    expect(e.querySelector('button[aria-label="Cuenta"]')).toBeNull();
  });

  it('«Cerrar sesión» cierra primero la sesión y después va al login (A2, A3)', async () => {
    const fixture = crear();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(
      true,
    );
    const boton = Array.from(el(fixture).querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Cerrar sesión'),
    ) as HTMLButtonElement;
    boton.click();
    expect(cerrarSesion).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledOnceWith(['/login']);
    expect(cerrarSesion.calls.count()).toBe(1);
  });

  it('en celular «Cerrar sesión» sigue visible, solo con ícono y aria-label', () => {
    const fixture = crear();
    celular.set(true);
    fixture.detectChanges();
    const boton = el(fixture).querySelector(
      'button[aria-label="Cerrar sesión"]',
    );
    expect(boton).not.toBeNull();
    expect(boton?.textContent).not.toContain('Cerrar sesión');
  });
});

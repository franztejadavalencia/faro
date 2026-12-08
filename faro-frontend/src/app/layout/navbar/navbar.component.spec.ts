import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSinAnimaciones } from '../../../testing/sin-animaciones';
import { AuthService } from '@services/auth/auth.service';
import { SessionService } from '@services/auth/session.service';
import { NavbarComponent } from './navbar.component';

describe('NavbarComponent · menú de cuenta', () => {
  function crear(rol: string | null, debeCambiarClave = false) {
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        { provide: AuthService, useValue: { cerrarSesion: () => undefined } },
        {
          provide: SessionService,
          useValue: {
            usuario: signal({ nombre: 'Ana', rol, debeCambiarClave }),
            debeCambiarClave: signal(debeCambiarClave),
          },
        },
      ],
    });
    const f = TestBed.createComponent(NavbarComponent);
    f.detectChanges();
    return f;
  }
  const abrirMenu = async (f: ReturnType<typeof crear>) => {
    (f.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('button[aria-label="Cuenta"]')
      ?.click();
    f.detectChanges();
    await f.whenStable();
  };
  const items = () =>
    Array.from(document.querySelectorAll('a[mat-menu-item]')).map(
      (a) => a.textContent?.trim() ?? '',
    );

  it('el Dueño ve «Seguridad de la cuenta» junto a «Cambiar contraseña»', async () => {
    const f = crear('Dueño');
    await abrirMenu(f);
    expect(items().some((t) => t.includes('Cambiar contraseña'))).toBeTrue();
    expect(
      items().some((t) => t.includes('Seguridad de la cuenta')),
    ).toBeTrue();
    const enlace = Array.from(
      document.querySelectorAll('a[mat-menu-item]'),
    ).find((a) => a.textContent?.includes('Seguridad'));
    expect(enlace?.getAttribute('href')).toBe('/cuenta/seguridad');
  });

  it('un empleado no la ve', async () => {
    const f = crear('Empleado');
    await abrirMenu(f);
    expect(items().some((t) => t.includes('Cambiar contraseña'))).toBeTrue();
    expect(
      items().some((t) => t.includes('Seguridad de la cuenta')),
    ).toBeFalse();
  });

  it('el administrador de plataforma tampoco', async () => {
    const f = crear('Administrador de plataforma');
    await abrirMenu(f);
    expect(
      items().some((t) => t.includes('Seguridad de la cuenta')),
    ).toBeFalse();
  });

  it('con clave temporal no hay menú de cuenta', () => {
    const f = crear('Dueño', true);
    expect(
      (f.nativeElement as HTMLElement).querySelector(
        'button[aria-label="Cuenta"]',
      ),
    ).toBeNull();
  });
});

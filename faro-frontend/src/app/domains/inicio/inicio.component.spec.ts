import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SessionService } from '@services/auth/session.service';
import { InicioComponent } from './inicio.component';

describe('InicioComponent', () => {
  function crear(puede: boolean, modulos = ['dashboard']) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: SessionService,
          useValue: {
            usuario: signal({
              nombre: 'Ana',
              negocio: { nombre: 'Tienda Demo' },
            }),
            puedeVer: (m: string) => puede && modulos.includes(m),
          },
        },
      ],
    });
    const f = TestBed.createComponent(InicioComponent);
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  }

  it('saluda y muestra el negocio', () => {
    const el = crear(false);
    expect(el.textContent).toContain('Hola, Ana');
    expect(el.textContent).toContain('Tienda Demo');
  });

  it('enlaza al dashboard solo con permiso', () => {
    expect(
      crear(true).querySelector('a[href="/dashboard"]')?.textContent,
    ).toContain('Ver el dashboard');
    TestBed.resetTestingModule();
    expect(crear(false).querySelector('a')).toBeNull();
  });

  it('al admin le enlaza los negocios y la bitácora de plataforma', () => {
    const el = crear(true, ['negocios', 'bitacora_plataforma']);
    expect(
      Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href')),
    ).toEqual(['/plataforma/negocios', '/plataforma/bitacora']);
  });
});

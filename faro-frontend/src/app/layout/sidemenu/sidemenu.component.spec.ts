import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { provideSinAnimaciones } from '../../../testing/sin-animaciones';
import { ItemMenu } from '@models/auth/sesion.model';
import { SessionService } from '@services/auth/session.service';
import { contieneRuta, SidemenuComponent } from './sidemenu.component';

const MENU: ItemMenu[] = [
  { codigo: 'inicio', nombre: 'Inicio', route: '/', icono: 'home' },
  {
    codigo: 'inventario',
    nombre: 'Inventario',
    route: null,
    icono: 'inventory_2',
    hijos: [
      {
        codigo: 'productos',
        nombre: 'Productos',
        route: '/productos',
        icono: 'category',
      },
      {
        codigo: 'categorias',
        nombre: 'Categorías',
        route: '/categorias',
        icono: 'label',
      },
    ],
  },
];

describe('SidemenuComponent', () => {
  let ocultarSidebarSiAngosta: jasmine.Spy;

  async function crear(url = '/') {
    ocultarSidebarSiAngosta = jasmine.createSpy('ocultarSidebarSiAngosta');
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([{ path: '**', children: [] }]),
        {
          provide: SessionService,
          useValue: { menu: signal(MENU), ocultarSidebarSiAngosta },
        },
      ],
    });
    await TestBed.inject(Router).navigateByUrl(url);
    const fixture = TestBed.createComponent(SidemenuComponent);
    fixture.detectChanges();
    return fixture;
  }

  const textos = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('.sidemenu-nombre')).map((n) =>
      n.textContent?.trim(),
    );

  it('un grupo empieza cerrado y se abre y cierra al pulsarlo', async () => {
    const fixture = await crear();
    const el = fixture.nativeElement as HTMLElement;
    expect(textos(el)).toEqual(['Inicio', 'Inventario']);

    const grupo = el.querySelector('button.sidemenu-item') as HTMLButtonElement;
    grupo.click();
    fixture.detectChanges();
    expect(textos(el)).toEqual([
      'Inicio',
      'Inventario',
      'Productos',
      'Categorías',
    ]);
    expect(grupo.getAttribute('aria-expanded')).toBe('true');

    grupo.click();
    fixture.detectChanges();
    expect(textos(el)).toEqual(['Inicio', 'Inventario']);
  });

  it('el grupo de la pantalla actual nace abierto y su hoja queda activa', async () => {
    const fixture = await crear('/productos');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(textos(el)).toContain('Productos');
    const activa = el.querySelector('.sidemenu-activo');
    expect(activa?.textContent).toContain('Productos');
  });

  it('elegir una hoja pide cerrar el menú si la pantalla es angosta', async () => {
    const fixture = await crear();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('a.sidemenu-item') as HTMLAnchorElement).click();
    expect(ocultarSidebarSiAngosta).toHaveBeenCalledTimes(1);
  });

  it('contieneRuta mira hijos y subrutas, no el prefijo parcial', () => {
    const inventario = MENU[1];
    expect(contieneRuta(inventario, '/productos')).toBeTrue();
    expect(contieneRuta(inventario, '/productos/5?x=1')).toBeTrue();
    expect(contieneRuta(inventario, '/productos-viejos')).toBeFalse();
  });
});

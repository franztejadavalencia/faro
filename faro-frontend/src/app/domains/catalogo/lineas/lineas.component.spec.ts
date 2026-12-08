import { HttpErrorResponse } from '@angular/common/http';
import {
  ComponentFixture,
  fakeAsync,
  TestBed,
  tick,
} from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { Linea } from '../models/linea.model';
import { LineaService } from '../services/linea.service';
import { LineasComponent } from './lineas.component';

const LACTEOS: Linea = { idLinea: 1, nombre: 'Lácteos', activa: true };
const ABARROTES: Linea = { idLinea: 2, nombre: 'Abarrotes', activa: false };

describe('LineasComponent', () => {
  let listar: jasmine.Spy;
  let desactivar: jasmine.Spy;
  let reactivar: jasmine.Spy;
  let abrir: jasmine.Spy;
  let acepta: boolean;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    p: { crear?: boolean; editar?: boolean; eliminar?: boolean } = {},
  ) {
    const { crear: c = true, editar = true, eliminar = true } = p;
    acepta = true;
    listar = jasmine.createSpy('listar').and.callFake((f) =>
      of({
        items: f.incluirInactivas ? [LACTEOS, ABARROTES] : [LACTEOS],
        total: f.incluirInactivas ? 2 : 1,
        pagina: f.pagina,
        tamano: 50,
      }),
    );
    desactivar = jasmine.createSpy('desactivar').and.returnValue(of(LACTEOS));
    reactivar = jasmine.createSpy('reactivar').and.returnValue(of(LACTEOS));
    abrir = jasmine.createSpy('open').and.callFake((componente) => ({
      afterClosed: () =>
        of(componente.name.includes('Desactivar') ? acepta : LACTEOS),
    }));
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        { provide: LineaService, useValue: { listar, desactivar, reactivar } },
        {
          provide: SessionService,
          useValue: {
            puedeCrear: () => c,
            puedeEditar: () => editar,
            puedeEliminar: () => eliminar,
          },
        },
        { provide: MatDialog, useValue: { open: abrir } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(LineasComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const boton = (f: ComponentFixture<unknown>, etiqueta: string) =>
    el(f).querySelector(
      `button[aria-label="${etiqueta}"]`,
    ) as HTMLButtonElement | null;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  interface Interno {
    alternarInactivas(v: boolean): void;
    buscar(t: string): void;
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;

  it('pide la primera página de activas con el tamaño de página y las lista', async () => {
    const f = crear();
    await asentar(f);
    expect(listar).toHaveBeenCalledWith(
      jasmine.objectContaining({ pagina: 1, tamano: 50 }),
    );
    expect(el(f).textContent).toContain('Lácteos');
    expect(el(f).textContent).not.toContain('Abarrotes');
  });

  it('con el conmutador pide también las desactivadas y muestra «Desactivada»', async () => {
    const f = crear();
    await asentar(f);
    interno(f).alternarInactivas(true);
    await asentar(f);
    expect(listar.calls.mostRecent().args[0].incluirInactivas).toBeTrue();
    expect(el(f).textContent).toContain('Desactivada');
    boton(f, 'Reactivar línea')!.click();
    await asentar(f);
    expect(reactivar).toHaveBeenCalledOnceWith(2);
    expect(aviso.exito).toHaveBeenCalledWith('Línea reactivada.');
  });

  it('la búsqueda espera 300 ms y vuelve a la página 1', fakeAsync(() => {
    const f = crear();
    tick();
    const antes = listar.calls.count();
    interno(f).buscar('lác');
    tick(299);
    expect(listar.calls.count()).toBe(antes);
    tick(1);
    expect(listar.calls.count()).toBe(antes + 1);
    expect(listar.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ q: 'lác', pagina: 1 }),
    );
  }));

  it('desactivar abre la confirmación; si la rechaza no llama al backend', async () => {
    const f = crear();
    await asentar(f);
    acepta = false;
    boton(f, 'Desactivar línea')!.click();
    await asentar(f);
    expect(desactivar).not.toHaveBeenCalled();
    acepta = true;
    boton(f, 'Desactivar línea')!.click();
    await asentar(f);
    expect(desactivar).toHaveBeenCalledOnceWith(1);
    expect(aviso.exito).toHaveBeenCalledWith('Línea desactivada.');
  });

  it('el 409 por productos activos sale en el aviso', async () => {
    const f = crear();
    await asentar(f);
    desactivar.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );
    boton(f, 'Desactivar línea')!.click();
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
  });

  it('renombrar abre el diálogo y recarga al guardar', async () => {
    const f = crear();
    await asentar(f);
    boton(f, 'Renombrar línea')!.click();
    expect(abrir.calls.mostRecent().args[1].data).toEqual({ linea: LACTEOS });
    await asentar(f);
    expect(listar.calls.count()).toBe(2);
  });

  it('los permisos ocultan los botones', async () => {
    const f = crear({ crear: false, editar: false, eliminar: false });
    await asentar(f);
    expect(el(f).querySelector('tbody button, header button')).toBeNull();
  });
});

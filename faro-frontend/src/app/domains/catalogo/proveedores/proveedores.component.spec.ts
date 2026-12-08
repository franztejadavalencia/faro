import { HttpErrorResponse } from '@angular/common/http';
import {
  ComponentFixture,
  fakeAsync,
  TestBed,
  tick,
} from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { Proveedor } from '../models/proveedor.model';
import { ProveedorService } from '../services/proveedor.service';
import { ProveedoresComponent } from './proveedores.component';

const ROSA: Proveedor = {
  idProveedor: 1,
  idPersona: 5,
  nombre: 'Rosa Quispe',
  tipo: 'NATURAL',
  tipoDocumento: 'CI',
  documento: '1234567',
  correo: 'rosa@x.com',
  telefono: null,
  notas: null,
  activo: true,
};
const LACTEOS: Proveedor = {
  ...ROSA,
  idProveedor: 2,
  idPersona: 6,
  nombre: 'Lácteos SRL',
  tipo: 'JURIDICA',
  tipoDocumento: 'NIT',
  documento: '1020304',
  activo: false,
};

describe('ProveedoresComponent', () => {
  let listar: jasmine.Spy;
  let desactivar: jasmine.Spy;
  let reactivar: jasmine.Spy;
  let confirmar: jasmine.Spy;
  let abrir: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    p: { crear?: boolean; editar?: boolean; eliminar?: boolean } = {},
  ) {
    const { crear: c = true, editar = true, eliminar = true } = p;
    listar = jasmine.createSpy('listar').and.callFake((f) => {
      const items = f.incluirInactivos ? [ROSA, LACTEOS] : [ROSA];
      return of({ items, total: items.length, pagina: 1, tamano: 50 });
    });
    desactivar = jasmine.createSpy('desactivar').and.returnValue(of(ROSA));
    reactivar = jasmine.createSpy('reactivar').and.returnValue(of(LACTEOS));
    confirmar = jasmine.createSpy('confirmar').and.resolveTo(true);
    abrir = jasmine
      .createSpy('open')
      .and.callFake(() => ({ afterClosed: () => of(ROSA) }));
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        {
          provide: ProveedorService,
          useValue: { listar, desactivar, reactivar },
        },
        {
          provide: SessionService,
          useValue: {
            puedeCrear: () => c,
            puedeEditar: () => editar,
            puedeEliminar: () => eliminar,
          },
        },
        { provide: ConfirmacionService, useValue: { confirmar } },
        { provide: MatDialog, useValue: { open: abrir } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(ProveedoresComponent);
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
    alternarInactivos(v: boolean): void;
    buscar(t: string): void;
    nuevo(): void;
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;

  it('lista nombre, tipo, documento con su tipo y contacto; lo que falta va con guion', async () => {
    const f = crear();
    await asentar(f);
    expect(listar).toHaveBeenCalledWith(
      jasmine.objectContaining({ pagina: 1, tamano: 50 }),
    );
    const fila = el(f).querySelector('tr.mat-mdc-row')!;
    expect(fila.textContent).toContain('Rosa Quispe');
    expect(fila.textContent).toContain('Persona');
    expect(fila.textContent).toContain('CI 1234567');
    expect(fila.textContent).toContain('rosa@x.com');
    expect(fila.textContent).toContain('—');
  });

  it('con el conmutador muestra a los desactivados como empresa, con texto e ícono, y los reactiva', async () => {
    const f = crear();
    await asentar(f);
    interno(f).alternarInactivos(true);
    await asentar(f);
    expect(listar.calls.mostRecent().args[0].incluirInactivos).toBeTrue();
    expect(el(f).textContent).toContain('Empresa');
    expect(el(f).textContent).toContain('Desactivado');
    boton(f, 'Reactivar proveedor')!.click();
    await asentar(f);
    expect(reactivar).toHaveBeenCalledOnceWith(2);
    expect(aviso.exito).toHaveBeenCalledWith('Proveedor reactivado.');
  });

  it('la búsqueda espera 300 ms y vuelve a la página 1', fakeAsync(() => {
    const f = crear();
    tick();
    const antes = listar.calls.count();
    interno(f).buscar('ros');
    tick(299);
    expect(listar.calls.count()).toBe(antes);
    tick(1);
    expect(listar.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ q: 'ros', pagina: 1 }),
    );
  }));

  it('desactivar pide confirmación; con 409 al reactivar sale el texto del backend', async () => {
    const f = crear();
    await asentar(f);
    confirmar.and.resolveTo(false);
    boton(f, 'Desactivar proveedor')!.click();
    await asentar(f);
    expect(desactivar).not.toHaveBeenCalled();
    confirmar.and.resolveTo(true);
    boton(f, 'Desactivar proveedor')!.click();
    await asentar(f);
    expect(desactivar).toHaveBeenCalledOnceWith(1);

    interno(f).alternarInactivos(true);
    await asentar(f);
    reactivar.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );
    boton(f, 'Reactivar proveedor')!.click();
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
  });

  it('nuevo y editar abren el diálogo y recargan al guardar', async () => {
    const f = crear();
    await asentar(f);
    interno(f).nuevo();
    expect(abrir.calls.mostRecent().args[1].data).toEqual({});
    await asentar(f);
    boton(f, 'Editar proveedor')!.click();
    expect(abrir.calls.mostRecent().args[1].data).toEqual({ proveedor: ROSA });
    await asentar(f);
    expect(listar.calls.count()).toBe(3);
  });

  it('los permisos ocultan los botones', async () => {
    const f = crear({ crear: false, editar: false, eliminar: false });
    await asentar(f);
    expect(el(f).querySelector('tbody button, header button')).toBeNull();
  });
});

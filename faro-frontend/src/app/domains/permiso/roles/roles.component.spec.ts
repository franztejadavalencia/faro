import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { Rol } from '../models/rol.model';
import { RolService } from '../services/rol.service';
import { MOTIVO_ROL_FIJO, RolesComponent } from './roles.component';

const DUENO: Rol = {
  idRolUsuario: 10,
  nombre: 'Dueño',
  descripcion: 'Todo',
  esFijo: true,
};
const CAJERO: Rol = {
  idRolUsuario: 20,
  nombre: 'Cajero',
  descripcion: null,
  esFijo: false,
};

describe('RolesComponent', () => {
  let listar: jasmine.Spy;
  let eliminar: jasmine.Spy;
  let confirmar: jasmine.Spy;
  let abrir: jasmine.Spy;
  let navigate: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;
  let resultadoDialogo: Rol | undefined;

  async function crear(
    permisos: { crear?: boolean; editar?: boolean; eliminar?: boolean } = {},
  ) {
    const { crear: c = true, editar = true, eliminar: e = true } = permisos;
    listar = jasmine.createSpy('listar').and.returnValue(of([DUENO, CAJERO]));
    eliminar = jasmine.createSpy('eliminar').and.returnValue(of(undefined));
    confirmar = jasmine.createSpy('confirmar').and.resolveTo(true);
    resultadoDialogo = CAJERO;
    abrir = jasmine
      .createSpy('open')
      .and.callFake(() => ({ afterClosed: () => of(resultadoDialogo) }));
    navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: RolService, useValue: { listar, eliminar } },
        {
          provide: SessionService,
          useValue: {
            puedeCrear: () => c,
            puedeEditar: () => editar,
            puedeEliminar: () => e,
            usuario: signal(null),
          },
        },
        { provide: ConfirmacionService, useValue: { confirmar } },
        { provide: MatDialog, useValue: { open: abrir } },
        { provide: Router, useValue: { navigate } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(RolesComponent);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;
  const fila = (f: { nativeElement: unknown }, texto: string) =>
    Array.from(el(f).querySelectorAll('tr.mat-mdc-row')).find((r) =>
      r.textContent?.includes(texto),
    ) as Element;
  const boton = (r: Element, etiqueta: string) =>
    r.querySelector(
      `button[aria-label="${etiqueta}"]`,
    ) as HTMLButtonElement | null;

  it('lista los roles y marca al Dueño como fijo', async () => {
    const f = await crear();
    expect(el(f).querySelectorAll('tr.mat-mdc-row').length).toBe(2);
    expect(fila(f, 'Dueño').textContent).toContain('Fijo');
    expect(fila(f, 'Cajero').textContent).toContain('Propio');
  });

  it('el rol fijo no se edita ni se elimina, pero sus permisos se ven', async () => {
    const f = await crear();
    expect(boton(fila(f, 'Dueño'), 'Editar rol')?.disabled).toBeTrue();
    expect(boton(fila(f, 'Dueño'), 'Eliminar rol')?.disabled).toBeTrue();
    expect(boton(fila(f, 'Cajero'), 'Editar rol')?.disabled).toBeFalse();
    expect(MOTIVO_ROL_FIJO).toContain('fijo');
    expect(fila(f, 'Dueño').textContent).toContain('Permisos');
  });

  it('«Permisos» lleva a la matriz del rol', async () => {
    const f = await crear();
    (
      Array.from(fila(f, 'Cajero').querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Permisos'),
      ) as HTMLButtonElement
    ).click();
    expect(navigate).toHaveBeenCalledOnceWith([
      '/seguridad/roles',
      20,
      'permisos',
    ]);
  });

  it('sin permisos no hay «Nuevo rol», editar ni eliminar', async () => {
    const f = await crear({ crear: false, editar: false, eliminar: false });
    expect(el(f).textContent).not.toContain('Nuevo rol');
    expect(boton(fila(f, 'Cajero'), 'Editar rol')).toBeNull();
    expect(boton(fila(f, 'Cajero'), 'Eliminar rol')).toBeNull();
  });

  it('«Nuevo rol» abre el formulario y recarga si se guardó', async () => {
    const f = await crear();
    (
      Array.from(el(f).querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Nuevo rol'),
      ) as HTMLButtonElement
    ).click();
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(listar).toHaveBeenCalledTimes(2);
  });

  it('eliminar pide una confirmación de peligro y recarga', async () => {
    const f = await crear();
    boton(fila(f, 'Cajero'), 'Eliminar rol')?.click();
    await f.whenStable();
    expect(confirmar.calls.mostRecent().args[0].peligro).toBeTrue();
    expect(eliminar).toHaveBeenCalledOnceWith(20);
    expect(listar).toHaveBeenCalledTimes(2);
  });

  it('un 409 por usuarios activos se avisa con el texto del backend', async () => {
    const f = await crear();
    const error = new HttpErrorResponse({ status: 409 });
    eliminar.and.returnValue(throwError(() => error));
    boton(fila(f, 'Cajero'), 'Eliminar rol')?.click();
    await f.whenStable();
    expect(aviso.errorApi).toHaveBeenCalledOnceWith(
      error,
      'No se pudo eliminar el rol',
    );
    expect(listar).toHaveBeenCalledTimes(1);
  });

  it('cancelar la confirmación no elimina', async () => {
    const f = await crear();
    confirmar.and.resolveTo(false);
    boton(fila(f, 'Cajero'), 'Eliminar rol')?.click();
    await f.whenStable();
    expect(eliminar).not.toHaveBeenCalled();
  });
});

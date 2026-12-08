import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MatrizRol } from '../models/rol.model';
import { RolService } from '../services/rol.service';
import {
  MatrizPermisosComponent,
  MOTIVO_DUENO_MATRIZ,
  MOTIVO_ROL_PROPIO,
  MOTIVO_SIN_PAR,
  MOTIVO_SIN_PERMISO_ROLES,
} from './matriz-permisos.component';

const op = (codigo: string, nombre: string, activo = false) => ({
  codigo,
  nombre,
  activo,
});

function matrizDePrueba(
  rol = {
    idRolUsuario: 20,
    nombre: 'Cajero',
    descripcion: null,
    esFijo: false,
  },
): MatrizRol {
  return {
    rol,
    modulos: [
      {
        codigo: 'pos',
        nombre: 'POS',
        grupo: 'Ventas',
        opciones: [op('ver', 'Ver', true), op('crear', 'Crear', true)],
      },
      {
        codigo: 'ventas',
        nombre: 'Ventas',
        grupo: 'Ventas',
        opciones: [op('ver', 'Ver'), op('anular', 'Anular')],
      },
      {
        codigo: 'gastos',
        nombre: 'Gastos',
        grupo: null,
        opciones: [op('ver', 'Ver')],
      },
    ],
  };
}

describe('MatrizPermisosComponent', () => {
  let matriz: jasmine.Spy;
  let guardarPermisos: jasmine.Spy;
  let navigate: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  async function crear(
    opciones: {
      id?: string;
      datos?: MatrizRol;
      miRol?: string;
      puedeEditar?: boolean;
      conPar?: (modulo: string, opcion: string) => boolean;
      falloAlCargar?: boolean;
    } = {},
  ) {
    const {
      id = '20',
      datos = matrizDePrueba(),
      miRol = 'Dueño',
      puedeEditar = true,
      conPar = () => true,
      falloAlCargar = false,
    } = opciones;
    matriz = jasmine
      .createSpy('matriz')
      .and.returnValue(
        falloAlCargar
          ? throwError(() => new HttpErrorResponse({ status: 404 }))
          : of(datos),
      );
    guardarPermisos = jasmine.createSpy('guardarPermisos');
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: RolService, useValue: { matriz, guardarPermisos } },
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id }) } },
        },
        {
          provide: SessionService,
          useValue: {
            usuario: signal({ rol: miRol }),
            puedeEditar: () => puedeEditar,
            tieneOpcionModuloSistema: conPar,
          },
        },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(MatrizPermisosComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;
  const casilla = (f: { nativeElement: unknown }, etiqueta: string) =>
    el(f).querySelector(
      `input[aria-label="${etiqueta}"]`,
    ) as HTMLInputElement | null;
  const boton = (f: { nativeElement: unknown }, texto: string) =>
    Array.from(el(f).querySelectorAll('button')).find((b) =>
      b.textContent?.includes(texto),
    ) as HTMLButtonElement | undefined;
  const marcar = (
    f: { detectChanges(): void; nativeElement: unknown },
    etiqueta: string,
  ) => {
    casilla(f, etiqueta)?.click();
    f.detectChanges();
  };

  it('pinta el grupo, los módulos y una casilla solo donde el módulo admite la opción', async () => {
    const f = await crear();
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('Permisos del rol Cajero');
    expect(texto).toContain('Ventas');
    expect(casilla(f, 'Ver en POS')?.checked).toBeTrue();
    expect(casilla(f, 'Crear en POS')?.checked).toBeTrue();
    expect(casilla(f, 'Anular en Ventas')?.checked).toBeFalse();
    // «Gastos» solo admite ver: no hay «Anular en Gastos».
    expect(casilla(f, 'Ver en Gastos')).not.toBeNull();
    expect(casilla(f, 'Anular en Gastos')).toBeNull();
    expect(texto).toContain('No aplica');
  });

  it('marcar y desmarcar activa «Guardar»; «Descartar» vuelve al estado guardado', async () => {
    const f = await crear();
    expect(boton(f, 'Guardar')?.disabled).toBeTrue();
    marcar(f, 'Anular en Ventas');
    expect(boton(f, 'Guardar')?.disabled).toBeFalse();
    expect(f.componentInstance.haySinEnviar()).toBeTrue();
    boton(f, 'Descartar')?.click();
    f.detectChanges();
    expect(casilla(f, 'Anular en Ventas')?.checked).toBeFalse();
    expect(f.componentInstance.haySinEnviar()).toBeFalse();
  });

  it('guarda con un solo PUT del conjunto completo y toma la matriz que responde', async () => {
    const f = await crear();
    const respuesta = matrizDePrueba();
    respuesta.modulos[1].opciones[1].activo = true; // ventas|anular
    guardarPermisos.and.returnValue(of(respuesta));
    marcar(f, 'Anular en Ventas');
    boton(f, 'Guardar')?.click();
    await f.whenStable();
    f.detectChanges();
    expect(guardarPermisos).toHaveBeenCalledOnceWith(20, [
      { modulo: 'pos', opcion: 'crear' },
      { modulo: 'pos', opcion: 'ver' },
      { modulo: 'ventas', opcion: 'anular' },
    ]);
    expect(aviso.exito).toHaveBeenCalled();
    expect(f.componentInstance.haySinEnviar()).toBeFalse();
  });

  it('un conjunto vacío es válido', async () => {
    const f = await crear();
    guardarPermisos.and.returnValue(of(matrizDePrueba()));
    marcar(f, 'Ver en POS');
    marcar(f, 'Crear en POS');
    boton(f, 'Guardar')?.click();
    await f.whenStable();
    expect(guardarPermisos).toHaveBeenCalledOnceWith(20, []);
  });

  it('un 403 del backend se avisa y lo marcado se conserva', async () => {
    const f = await crear();
    const error = new HttpErrorResponse({ status: 403 });
    guardarPermisos.and.returnValue(throwError(() => error));
    marcar(f, 'Anular en Ventas');
    boton(f, 'Guardar')?.click();
    await f.whenStable();
    f.detectChanges();
    expect(aviso.errorApi).toHaveBeenCalledOnceWith(
      error,
      'No se pudieron guardar los permisos',
    );
    expect(casilla(f, 'Anular en Ventas')?.checked).toBeTrue();
    expect(f.componentInstance.haySinEnviar()).toBeTrue();
  });

  it('el Dueño es de solo lectura: sin botones y con las casillas deshabilitadas', async () => {
    const f = await crear({
      datos: matrizDePrueba({
        idRolUsuario: 10,
        nombre: 'Dueño',
        descripcion: null,
        esFijo: true,
      }),
      miRol: 'Empleado',
    });
    expect(el(f).textContent).toContain(MOTIVO_DUENO_MATRIZ);
    expect(boton(f, 'Guardar')).toBeUndefined();
    expect(casilla(f, 'Ver en POS')?.disabled).toBeTrue();
  });

  it('el rol propio del editor es de solo lectura', async () => {
    const f = await crear({ miRol: 'Cajero' });
    expect(el(f).textContent).toContain(MOTIVO_ROL_PROPIO);
    expect(boton(f, 'Guardar')).toBeUndefined();
    expect(casilla(f, 'Ver en POS')?.disabled).toBeTrue();
  });

  it('sin `roles.editar` también es de solo lectura', async () => {
    const f = await crear({ puedeEditar: false });
    expect(el(f).textContent).toContain(MOTIVO_SIN_PERMISO_ROLES);
    expect(casilla(f, 'Ver en POS')?.disabled).toBeTrue();
  });

  it('anti-escalada: las casillas de pares que el editor no tiene quedan deshabilitadas', async () => {
    const f = await crear({
      miRol: 'Empleado',
      conPar: (modulo, opcion) => !(modulo === 'ventas' && opcion === 'anular'),
    });
    expect(casilla(f, 'Anular en Ventas')?.disabled).toBeTrue();
    expect(casilla(f, 'Ver en Ventas')?.disabled).toBeFalse();
    expect(casilla(f, 'Ver en POS')?.disabled).toBeFalse();
    expect(MOTIVO_SIN_PAR).toContain('no puede');
  });

  it('un id que no es un número vuelve a la lista de roles', async () => {
    await crear({ id: 'abc' });
    expect(matriz).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledOnceWith(['/seguridad/roles']);
  });

  it('un error al cargar se avisa y no deja editar', async () => {
    const f = await crear({ falloAlCargar: true });
    expect(aviso.errorApi).toHaveBeenCalledTimes(1);
    expect(el(f).textContent).toContain('No se pudo cargar la matriz');
    expect(boton(f, 'Guardar')).toBeUndefined();
  });
});

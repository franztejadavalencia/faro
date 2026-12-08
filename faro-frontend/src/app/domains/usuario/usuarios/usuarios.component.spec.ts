import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { usuarioDePrueba } from '../../../../testing/usuario-prueba';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { Usuario } from '../models/usuario.model';
import { UsuarioService } from '../services/usuario.service';
import {
  MOTIVO_DE_BAJA,
  MOTIVO_DUENO,
  MOTIVO_FILA_PROPIA,
  UsuariosComponent,
} from './usuarios.component';

describe('UsuariosComponent', () => {
  const YO = usuarioDePrueba({
    idUsuario: 1,
    nombre: 'Dueña Demo',
    usuario: 'demo',
    rol: { idRolUsuario: 10, nombre: 'Dueño', esFijo: true },
  });
  const ROSA = usuarioDePrueba();
  const BLOQUEADO = usuarioDePrueba({
    idUsuario: 3,
    nombre: 'Luis Mamani',
    usuario: 'luis',
    bloqueado: true,
    debeCambiarClave: true,
    totpActivo: true,
  });
  const BAJA = usuarioDePrueba({
    idUsuario: 4,
    nombre: 'Ana Baja',
    usuario: 'ana',
    activo: false,
  });

  let listar: jasmine.Spy;
  let desbloquear: jasmine.Spy;
  let darDeBaja: jasmine.Spy;
  let confirmar: jasmine.Spy;
  let abrir: jasmine.Spy;
  let alCerrar: boolean;

  async function crear(
    opciones: {
      crear?: boolean;
      editar?: boolean;
      eliminar?: boolean;
      lista?: Usuario[];
    } = {},
  ) {
    const {
      crear: c = true,
      editar = true,
      eliminar = true,
      lista = [YO, ROSA, BLOQUEADO],
    } = opciones;
    listar = jasmine.createSpy('listar').and.returnValue(of(lista));
    desbloquear = jasmine
      .createSpy('desbloquear')
      .and.returnValue(of(undefined));
    darDeBaja = jasmine.createSpy('darDeBaja').and.returnValue(of(undefined));
    confirmar = jasmine.createSpy('confirmar').and.resolveTo(true);
    alCerrar = true;
    abrir = jasmine
      .createSpy('open')
      .and.callFake(() => ({ afterClosed: () => of(alCerrar) }));
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        {
          provide: UsuarioService,
          useValue: { listar, desbloquear, darDeBaja },
        },
        {
          provide: SessionService,
          useValue: {
            usuario: signal({ id: 1 }),
            puedeCrear: () => c,
            puedeEditar: () => editar,
            puedeEliminar: () => eliminar,
          },
        },
        { provide: ConfirmacionService, useValue: { confirmar } },
        { provide: MatDialog, useValue: { open: abrir } },
        {
          provide: AvisoService,
          useValue: jasmine.createSpyObj('AvisoService', [
            'exito',
            'error',
            'errorApi',
          ]),
        },
      ],
    });
    const fixture = TestBed.createComponent(UsuariosComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;
  const filas = (f: { nativeElement: unknown }) =>
    Array.from(el(f).querySelectorAll('tr.mat-mdc-row'));
  const boton = (fila: Element, etiqueta: string) =>
    fila.querySelector(
      `button[aria-label="${etiqueta}"]`,
    ) as HTMLButtonElement | null;
  const filaDe = (f: { nativeElement: unknown }, texto: string) =>
    filas(f).find((r) => r.textContent?.includes(texto)) as Element;

  it('carga los usuarios activos al abrirse', async () => {
    const f = await crear();
    expect(listar).toHaveBeenCalledOnceWith('ACTIVOS');
    expect(filas(f).length).toBe(3);
  });

  it('cambiar el estado vuelve a pedir la lista', async () => {
    const f = await crear();
    const toggles = el(f).querySelectorAll('mat-button-toggle button');
    (toggles[1] as HTMLButtonElement).click();
    expect(listar).toHaveBeenCalledWith('INACTIVOS');
  });

  it('el buscador filtra sin tildes ni mayúsculas y sin volver al servidor', async () => {
    const f = await crear();
    const campo = el(f).querySelector('input[type=search]') as HTMLInputElement;
    campo.value = 'LUIS';
    campo.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(filas(f).length).toBe(1);
    expect(filas(f)[0].textContent).toContain('Luis Mamani');
    expect(listar).toHaveBeenCalledTimes(1);
  });

  it('muestra bloqueado, clave temporal y 2FA con texto además del color', async () => {
    const f = await crear();
    const texto = filaDe(f, 'Luis Mamani').textContent ?? '';
    expect(texto).toContain('Bloqueado');
    expect(texto).toContain('Clave temporal');
    expect(texto).toContain('2FA activa');
  });

  it('la fila propia y la del Dueño no tienen acciones (409 en el backend)', async () => {
    const f = await crear();
    for (const etiqueta of [
      'Editar usuario',
      'Restablecer clave',
      'Dar de baja',
    ]) {
      expect(boton(filaDe(f, 'Dueña Demo'), etiqueta)?.disabled).toBeTrue();
      expect(boton(filaDe(f, 'Rosa Quispe'), etiqueta)?.disabled).toBeFalse();
    }
    expect(MOTIVO_FILA_PROPIA).toContain('propio');
    expect(MOTIVO_DUENO).toContain('Dueño');
  });

  it('el Dueño que no es la sesión también queda sin acciones', async () => {
    const otroDueno = usuarioDePrueba({
      idUsuario: 9,
      nombre: 'Otro Dueño',
      rol: { idRolUsuario: 10, nombre: 'Dueño', esFijo: true },
    });
    const f = await crear({ lista: [otroDueno] });
    expect(
      boton(filaDe(f, 'Otro Dueño'), 'Editar usuario')?.disabled,
    ).toBeTrue();
  });

  it('un usuario dado de baja es de solo lectura', async () => {
    const f = await crear({ lista: [BAJA] });
    expect(boton(filaDe(f, 'Ana Baja'), 'Editar usuario')?.disabled).toBeTrue();
    expect(filaDe(f, 'Ana Baja').textContent).toContain('Dado de baja');
    expect(MOTIVO_DE_BAJA).toContain('baja');
  });

  it('«Desbloquear» solo aparece en un usuario bloqueado', async () => {
    const f = await crear();
    expect(
      boton(filaDe(f, 'Luis Mamani'), 'Desbloquear usuario'),
    ).not.toBeNull();
    expect(boton(filaDe(f, 'Rosa Quispe'), 'Desbloquear usuario')).toBeNull();
  });

  it('sin permisos no hay «Nuevo usuario» ni acciones', async () => {
    const f = await crear({ crear: false, editar: false, eliminar: false });
    expect(el(f).textContent).not.toContain('Nuevo usuario');
    expect(boton(filaDe(f, 'Rosa Quispe'), 'Editar usuario')).toBeNull();
    expect(boton(filaDe(f, 'Rosa Quispe'), 'Dar de baja')).toBeNull();
  });

  it('«Nuevo usuario» abre el formulario y, si guardó, recarga la lista', async () => {
    const f = await crear();
    const nuevo = Array.from(el(f).querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Nuevo usuario'),
    ) as HTMLButtonElement;
    nuevo.click();
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(listar).toHaveBeenCalledTimes(2);
  });

  it('si el formulario se cierra sin guardar, no recarga', async () => {
    const f = await crear();
    alCerrar = false;
    boton(filaDe(f, 'Rosa Quispe'), 'Editar usuario')?.click();
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(listar).toHaveBeenCalledTimes(1);
  });

  it('desbloquear pide confirmación, llama a la API y recarga', async () => {
    const f = await crear();
    boton(filaDe(f, 'Luis Mamani'), 'Desbloquear usuario')?.click();
    await f.whenStable();
    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(desbloquear).toHaveBeenCalledOnceWith(3);
    expect(listar).toHaveBeenCalledTimes(2);
  });

  it('cancelar la confirmación no llama a la API', async () => {
    const f = await crear();
    confirmar.and.resolveTo(false);
    boton(filaDe(f, 'Luis Mamani'), 'Desbloquear usuario')?.click();
    await f.whenStable();
    expect(desbloquear).not.toHaveBeenCalled();
  });

  it('dar de baja es una confirmación de peligro y recarga', async () => {
    const f = await crear();
    boton(filaDe(f, 'Rosa Quispe'), 'Dar de baja')?.click();
    await f.whenStable();
    expect(confirmar.calls.mostRecent().args[0].peligro).toBeTrue();
    expect(darDeBaja).toHaveBeenCalledOnceWith(2);
    expect(listar).toHaveBeenCalledTimes(2);
  });
});

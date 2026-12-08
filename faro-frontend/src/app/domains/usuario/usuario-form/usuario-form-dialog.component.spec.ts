import { HttpErrorResponse } from '@angular/common/http';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { usuarioDePrueba } from '../../../../testing/usuario-prueba';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { Rol } from '../../permiso/models/rol.model';
import { RolService } from '../../permiso/services/rol.service';
import { PersonaBuscada, Usuario } from '../models/usuario.model';
import { PersonaService } from '../services/persona.service';
import { UsuarioService } from '../services/usuario.service';
import {
  ESPERA_BUSQUEDA_MS,
  PersonaSelectorComponent,
} from '@shared/components/persona-selector/persona-selector.component';
import { UsuarioFormDialogComponent } from './usuario-form-dialog.component';

/** Lo protegido del componente que el spec maneja directo (la interfaz real la cubren los e2e a mano). */
interface Interno {
  form: UsuarioFormDialogComponent['form'];
  rolesAsignables: () => Rol[];
  enviando: () => boolean;
  motivoPersona(p: PersonaBuscada): string | null;
  guardar(): Promise<void>;
  cancelar(): Promise<void>;
}

/** El selector de persona compartido (V2b): la búsqueda y el modo viven ahí. */
interface InternoSelector {
  resultados: () => PersonaBuscada[];
  buscar(texto: string): void;
  alElegirPersona(p: PersonaBuscada | null): void;
  cambiarModo(modo: 'existente' | 'nueva'): void;
}

const ROLES: Rol[] = [
  { idRolUsuario: 10, nombre: 'Dueño', descripcion: null, esFijo: true },
  { idRolUsuario: 20, nombre: 'Empleado', descripcion: null, esFijo: false },
  { idRolUsuario: 21, nombre: 'Cajero', descripcion: null, esFijo: false },
];
const LIBRE: PersonaBuscada = {
  idPersona: 5,
  nombre: 'Rosa Quispe',
  tipoDocumento: 'CI',
  documento: '123',
  correo: null,
  telefono: null,
  tieneUsuario: false,
};
const OCUPADA: PersonaBuscada = {
  ...LIBRE,
  idPersona: 6,
  nombre: 'Luis',
  tieneUsuario: true,
};

describe('UsuarioFormDialogComponent', () => {
  let crearUsuario: jasmine.Spy;
  let actualizar: jasmine.Spy;
  let buscarPersonas: jasmine.Spy;
  let confirmar: jasmine.Spy;
  let close: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function montar(usuario?: Usuario) {
    crearUsuario = jasmine.createSpy('crear').and.returnValue(of({}));
    actualizar = jasmine.createSpy('actualizar').and.returnValue(of({}));
    buscarPersonas = jasmine
      .createSpy('buscar')
      .and.returnValue(of([LIBRE, OCUPADA]));
    confirmar = jasmine.createSpy('confirmar').and.resolveTo(true);
    close = jasmine.createSpy('close');
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        {
          provide: UsuarioService,
          useValue: { crear: crearUsuario, actualizar },
        },
        { provide: PersonaService, useValue: { buscar: buscarPersonas } },
        { provide: RolService, useValue: { listar: () => of(ROLES) } },
        { provide: ConfirmacionService, useValue: { confirmar } },
        { provide: AvisoService, useValue: aviso },
        { provide: MatDialogRef, useValue: { close } },
        { provide: MAT_DIALOG_DATA, useValue: { usuario } },
      ],
    });
    const fixture = TestBed.createComponent(UsuarioFormDialogComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance as unknown as Interno;
    const s = fixture.debugElement.query(By.directive(PersonaSelectorComponent))
      ?.componentInstance as InternoSelector;
    return { fixture, c, s };
  }

  const llenarAcceso = (c: Interno, clave = 'Clave12345') => {
    c.form.controls.usuario.setValue('rosa@tienda.com');
    c.form.controls.claveTemporal.setValue(clave);
    c.form.controls.idRolUsuario.setValue(20);
  };

  describe('alta', () => {
    it('ofrece solo los roles que no son fijos', async () => {
      const { fixture, c } = montar();
      await fixture.whenStable();
      expect(c.rolesAsignables().map((r) => r.nombre)).toEqual([
        'Empleado',
        'Cajero',
      ]);
    });

    it('no busca con menos de 2 letras y junta las teclas seguidas en una búsqueda', fakeAsync(() => {
      const { s } = montar();
      s.buscar('r');
      tick(ESPERA_BUSQUEDA_MS);
      expect(buscarPersonas).not.toHaveBeenCalled();
      s.buscar('ro');
      s.buscar('ros');
      tick(ESPERA_BUSQUEDA_MS);
      expect(buscarPersonas).toHaveBeenCalledOnceWith('ros');
      expect(s.resultados().length).toBe(2);
    }));

    it('una persona que ya tiene usuario sale deshabilitada con su motivo', () => {
      const { c } = montar();
      expect(c.motivoPersona(OCUPADA)).toBe('Ya tiene un usuario');
      expect(c.motivoPersona(LIBRE)).toBeNull();
    });

    it('crea con una persona existente: solo `idPersona`, sin datos de persona', async () => {
      const { c } = montar();
      c.form.controls.idPersona.setValue(5);
      llenarAcceso(c);
      await c.guardar();
      expect(crearUsuario).toHaveBeenCalledOnceWith({
        idPersona: 5,
        usuario: 'rosa@tienda.com',
        claveTemporal: 'Clave12345',
        idRolUsuario: 20,
      });
      expect(close).toHaveBeenCalledOnceWith(true);
    });

    it('sin elegir persona no crea', async () => {
      const { c } = montar();
      llenarAcceso(c);
      await c.guardar();
      expect(crearUsuario).not.toHaveBeenCalled();
      expect(aviso.error).toHaveBeenCalled();
    });

    it('crea con una persona nueva en el mismo formulario: recorta y omite lo vacío', async () => {
      const { c, s } = montar();
      s.cambiarModo('nueva');
      c.form.controls.persona.patchValue({
        nombre: '  Rosa ',
        paterno: 'Quispe',
        tipoDocumento: 'CI',
        documento: '1234567',
        correo: 'rosa@tienda.com',
      });
      llenarAcceso(c);
      await c.guardar();
      expect(crearUsuario).toHaveBeenCalledOnceWith({
        persona: {
          nombre: 'Rosa',
          paterno: 'Quispe',
          tipoDocumento: 'CI',
          documento: '1234567',
          correo: 'rosa@tienda.com',
        },
        usuario: 'rosa@tienda.com',
        claveTemporal: 'Clave12345',
        idRolUsuario: 20,
      });
    });

    it('con persona nueva el nombre es obligatorio y el documento va completo', async () => {
      const { c, s } = montar();
      s.cambiarModo('nueva');
      llenarAcceso(c);
      await c.guardar();
      expect(crearUsuario).not.toHaveBeenCalled();
      c.form.controls.persona.patchValue({ nombre: 'Rosa', documento: '123' });
      expect(
        c.form.controls.persona.hasError('documentoIncompleto'),
      ).toBeTrue();
      await c.guardar();
      expect(crearUsuario).not.toHaveBeenCalled();
    });

    it('volver a buscar descarta la persona nueva, y al revés', () => {
      const { c, s } = montar();
      s.cambiarModo('nueva');
      c.form.controls.persona.patchValue({ nombre: 'Rosa' });
      s.cambiarModo('existente');
      expect(c.form.controls.persona.value.nombre).toBe('');
      expect(c.form.controls.persona.disabled).toBeTrue();
      expect(c.form.controls.idPersona.enabled).toBeTrue();
    });

    it('una clave de menos de 8 caracteres no se envía', async () => {
      const { c } = montar();
      c.form.controls.idPersona.setValue(5);
      llenarAcceso(c, 'corta');
      await c.guardar();
      expect(crearUsuario).not.toHaveBeenCalled();
      expect(c.form.controls.claveTemporal.hasError('minlength')).toBeTrue();
    });

    it('un usuario con espacios no es válido', () => {
      const { c } = montar();
      c.form.controls.usuario.setValue('rosa quispe');
      expect(c.form.controls.usuario.hasError('pattern')).toBeTrue();
    });

    it('un login ya tomado se marca en el campo, sin aviso de error genérico', async () => {
      const { c } = montar();
      crearUsuario.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { message: 'Ese nombre de usuario no está disponible.' },
            }),
        ),
      );
      c.form.controls.idPersona.setValue(5);
      llenarAcceso(c);
      await c.guardar();
      expect(c.form.controls.usuario.hasError('ocupado')).toBeTrue();
      expect(aviso.errorApi).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
    });

    it('un 403 de jerarquía o anti-escalada se avisa tal cual y el diálogo sigue abierto', async () => {
      const { c } = montar();
      const error = new HttpErrorResponse({ status: 403 });
      crearUsuario.and.returnValue(throwError(() => error));
      c.form.controls.idPersona.setValue(5);
      llenarAcceso(c);
      await c.guardar();
      expect(aviso.errorApi).toHaveBeenCalledOnceWith(
        error,
        'No se pudo crear el usuario',
      );
      expect(close).not.toHaveBeenCalled();
      expect(c.enviando()).toBeFalse();
    });

    it('cancelar sin cambios cierra; con cambios pide confirmar la salida', async () => {
      const { c } = montar();
      await c.cancelar();
      expect(close).toHaveBeenCalledOnceWith(false);
      close.calls.reset();
      c.form.controls.usuario.setValue('x');
      c.form.controls.usuario.markAsDirty();
      confirmar.and.resolveTo(false);
      await c.cancelar();
      expect(confirmar).toHaveBeenCalledTimes(1);
      expect(close).not.toHaveBeenCalled();
      confirmar.and.resolveTo(true);
      await c.cancelar();
      expect(close).toHaveBeenCalledOnceWith(false);
    });
  });

  describe('edición', () => {
    it('solo cambia el rol y el contacto: sin login, clave ni documento', async () => {
      const { c } = montar(usuarioDePrueba());
      expect(c.form.controls.usuario.disabled).toBeTrue();
      expect(c.form.controls.claveTemporal.disabled).toBeTrue();
      expect(c.form.controls.persona.controls.documento.disabled).toBeTrue();
      expect(c.form.controls.idRolUsuario.value).toBe(20);
      c.form.controls.idRolUsuario.setValue(21);
      c.form.controls.persona.patchValue({ telefono: ' 70000000 ' });
      await c.guardar();
      expect(crearUsuario).not.toHaveBeenCalled();
      expect(actualizar).toHaveBeenCalledOnceWith(2, {
        idRolUsuario: 21,
        persona: {
          nombre: 'Rosa',
          paterno: 'Quispe',
          materno: undefined,
          correo: 'rosa@tienda.com',
          telefono: '70000000',
        },
      });
      expect(close).toHaveBeenCalledOnceWith(true);
    });
  });
});

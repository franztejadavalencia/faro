import { Clipboard } from '@angular/cdk/clipboard';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { CLAVE_SESION, SessionService } from '@services/auth/session.service';
import { respuestaSesion } from '../../../../testing/sesion-prueba';
import { AvisoService, MAXIMO_AVISOS } from './aviso.service';

describe('AvisoService', () => {
  let servicio: AvisoService;
  let copiar: jasmine.Spy;

  beforeEach(() => {
    localStorage.removeItem(CLAVE_SESION);
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-11-22T10:00:00'));
    copiar = jasmine.createSpy('copy').and.returnValue(true);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: Router,
          useValue: {
            url: '/seguridad/usuarios?pagina=2',
            navigate: () => Promise.resolve(true),
          },
        },
        { provide: Clipboard, useValue: { copy: copiar } },
      ],
    });
    servicio = TestBed.inject(AvisoService);
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    jasmine.clock().uninstall();
    localStorage.removeItem(CLAVE_SESION);
  });

  const avisos = () => servicio.avisos();
  const ultimo = () => avisos()[avisos().length - 1];

  it('éxito e información se cierran a los 5 s; advertencia a los 8 s', () => {
    servicio.exito('a');
    servicio.info('b');
    servicio.advertencia('c');
    jasmine.clock().tick(4999);
    expect(avisos().length).toBe(3);
    jasmine.clock().tick(1);
    expect(avisos().map((a) => a.tipo)).toEqual(['advertencia']);
    jasmine.clock().tick(3000);
    expect(avisos()).toEqual([]);
  });

  it('el error se queda hasta que el usuario lo cierra', () => {
    servicio.error('falló');
    jasmine.clock().tick(60_000);
    expect(avisos().length).toBe(1);
    servicio.cerrar(ultimo().id);
    expect(avisos()).toEqual([]);
  });

  it('apila: dos errores seguidos quedan los dos', () => {
    servicio.error('primero');
    servicio.error('segundo');
    expect(avisos().map((a) => a.mensajes[0])).toEqual(['primero', 'segundo']);
  });

  it('un aviso idéntico dentro de 2 s no se repite; pasado el tiempo, sí', () => {
    servicio.error('guardado');
    servicio.error('guardado');
    expect(avisos().length).toBe(1);
    jasmine.clock().tick(2000);
    servicio.error('guardado');
    expect(avisos().length).toBe(2);
  });

  it(`con ${MAXIMO_AVISOS} visibles sale el más antiguo que no sea error`, () => {
    servicio.error('e1');
    servicio.exito('x1');
    servicio.error('e2');
    servicio.error('e3');
    servicio.error('e4');
    servicio.error('e5');
    expect(avisos().map((a) => a.mensajes[0])).toEqual([
      'e1',
      'e2',
      'e3',
      'e4',
      'e5',
    ]);
    servicio.error('e6');
    expect(avisos().map((a) => a.mensajes[0])).toEqual([
      'e2',
      'e3',
      'e4',
      'e5',
      'e6',
    ]);
  });

  it('con el mouse encima no se cierra; al salir sigue con el tiempo que le quedaba', () => {
    servicio.exito('hecho');
    const id = ultimo().id;
    jasmine.clock().tick(3000);
    servicio.pausar(id);
    jasmine.clock().tick(10_000);
    expect(avisos().length).toBe(1);
    servicio.reanudar(id);
    jasmine.clock().tick(1999);
    expect(avisos().length).toBe(1);
    jasmine.clock().tick(1);
    expect(avisos()).toEqual([]);
  });

  it('guarda la pantalla sin el texto de consulta', () => {
    servicio.info('x');
    expect(ultimo().pantalla).toBe('/seguridad/usuarios');
  });

  it('errorApi: un arreglo del ValidationPipe queda como lista, con el título dado', () => {
    servicio.errorApi(
      new HttpErrorResponse({
        status: 400,
        error: { message: ['usuario es obligatorio', 'clave es obligatoria'] },
      }),
      'No se pudo guardar el usuario',
    );
    expect(ultimo().titulo).toBe('No se pudo guardar el usuario');
    expect(ultimo().mensajes).toEqual([
      'usuario es obligatorio',
      'clave es obligatoria',
    ]);
    expect(ultimo().estadoHttp).toBe(400);
  });

  it('errorApi: un mensaje largo llega completo', () => {
    const largo = 'x'.repeat(300);
    servicio.errorApi(
      new HttpErrorResponse({ status: 400, error: { message: largo } }),
    );
    expect(ultimo().mensajes[0].length).toBe(300);
  });

  it('errorApi: lee el Nº de la cabecera o del cuerpo, y el método da el título', () => {
    servicio.errorApi(
      new HttpErrorResponse({
        status: 500,
        headers: new HttpHeaders({ 'X-Request-Id': 'a1b2c3d4-5e6f' }),
        error: { message: 'x', metodo: 'POST', ruta: '/api/usuarios' },
      }),
    );
    expect(ultimo().idSolicitud).toBe('a1b2c3d4-5e6f');
    expect(ultimo().titulo).toBe('No se pudo guardar');
    expect(ultimo().operacion).toBe('POST /api/usuarios');
    servicio.errorApi(
      new HttpErrorResponse({
        status: 400,
        error: { message: 'y', idSolicitud: 'zzzz1111-0000' },
      }),
    );
    expect(ultimo().idSolicitud).toBe('zzzz1111-0000');
  });

  it('sin respuesta del servidor dice «Sin conexión con el servidor», sin título ni Nº', () => {
    servicio.errorApi(
      new HttpErrorResponse({ status: 0 }),
      'No se pudo guardar',
    );
    expect(ultimo().mensajes).toEqual(['Sin conexión con el servidor']);
    expect(ultimo().titulo).toBe('');
    expect(ultimo().idSolicitud).toBeUndefined();
  });

  it('copiar arma el texto con FARO, el usuario y el negocio, y confirma', () => {
    TestBed.inject(SessionService).guardar(respuestaSesion());
    servicio.errorApi(
      new HttpErrorResponse({
        status: 409,
        headers: new HttpHeaders({ 'X-Request-Id': 'a1b2c3d4-5e6f' }),
        error: {
          message: 'Ya existe un registro con esos datos.',
          metodo: 'POST',
          ruta: '/api/usuarios',
        },
      }),
    );
    servicio.copiar(ultimo());
    const texto = copiar.calls.mostRecent().args[0] as string;
    expect(texto).toContain('FARO — Error');
    expect(texto).toContain('Usuario: Ana Pérez');
    expect(texto).toContain('Negocio: Tienda Ana');
    expect(texto).toContain('Operación: POST /api/usuarios');
    expect(texto).toContain('Estado: 409');
    expect(texto).toContain('Nº de solicitud: a1b2c3d4-5e6f');
    expect(texto).toContain('Motivo: Ya existe un registro con esos datos.');
    expect(ultimo().tipo).toBe('exito');
    expect(ultimo().mensajes).toEqual(['Copiado al portapapeles']);
  });

  it('si no se puede copiar, avisa con un error', () => {
    copiar.and.returnValue(false);
    servicio.error('x');
    servicio.copiar(ultimo());
    expect(ultimo().tipo).toBe('error');
    expect(ultimo().mensajes[0]).toContain('No se pudo copiar');
  });
});

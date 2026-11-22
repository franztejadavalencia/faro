import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';

import {
  leerErrorApi,
  numeroCorto,
  textoParaCopiar,
  tituloPorMetodo,
} from './aviso.util';

/** Cuerpo exacto que arma el filtro de B9 (`architecture.md` §10). */
const CUERPO_B9 = {
  statusCode: 409,
  message: 'Ya existe un registro con esos datos.',
  error: 'Conflict',
  idSolicitud: '0f8fad5b-d9cb-469f-a165-70867728950e',
  metodo: 'POST',
  ruta: '/api/usuarios',
};

describe('leerErrorApi', () => {
  it('lee el cuerpo de B9: mensaje, estado, Nº, método y operación', () => {
    const leido = leerErrorApi(
      new HttpErrorResponse({ status: 409, error: CUERPO_B9 }),
    );
    expect(leido).toEqual({
      mensajes: ['Ya existe un registro con esos datos.'],
      estadoHttp: 409,
      idSolicitud: CUERPO_B9.idSolicitud,
      operacion: 'POST /api/usuarios',
      metodo: 'POST',
      sinConexion: false,
    });
  });

  it('prefiere el Nº de la cabecera X-Request-Id', () => {
    const leido = leerErrorApi(
      new HttpErrorResponse({
        status: 403,
        headers: new HttpHeaders({ 'X-Request-Id': 'aaaa1111-cabecera' }),
        error: { ...CUERPO_B9, statusCode: 403 },
      }),
    );
    expect(leido.idSolicitud).toBe('aaaa1111-cabecera');
  });

  it('un arreglo del ValidationPipe queda como lista', () => {
    const leido = leerErrorApi(
      new HttpErrorResponse({
        status: 400,
        error: {
          ...CUERPO_B9,
          statusCode: 400,
          message: ['usuario es obligatorio', 'clave es obligatoria'],
        },
      }),
    );
    expect(leido.mensajes).toEqual([
      'usuario es obligatorio',
      'clave es obligatoria',
    ]);
  });

  it('status 0: «Sin conexión con el servidor», sin Nº', () => {
    const leido = leerErrorApi(new HttpErrorResponse({ status: 0 }));
    expect(leido.mensajes).toEqual(['Sin conexión con el servidor']);
    expect(leido.sinConexion).toBeTrue();
    expect(leido.idSolicitud).toBeUndefined();
  });

  it('sin cuerpo útil, un mensaje genérico', () => {
    expect(
      leerErrorApi(new HttpErrorResponse({ status: 502, error: 'Bad Gateway' }))
        .mensajes,
    ).toEqual(['Ocurrió un error inesperado.']);
    expect(leerErrorApi(undefined).mensajes).toEqual([
      'Ocurrió un error inesperado.',
    ]);
  });

  it('un Error común da su mensaje', () => {
    expect(leerErrorApi(new Error('falló')).mensajes).toEqual(['falló']);
  });
});

describe('tituloPorMetodo y numeroCorto', () => {
  it('título según el método', () => {
    expect(tituloPorMetodo('GET')).toBe('No se pudo cargar');
    expect(tituloPorMetodo('DELETE')).toBe('No se pudo eliminar');
    expect(tituloPorMetodo('PATCH')).toBe('No se pudo guardar');
    expect(tituloPorMetodo(undefined)).toBe('Error');
  });

  it('Nº corto de 8 caracteres', () => {
    expect(numeroCorto(CUERPO_B9.idSolicitud)).toBe('0f8fad5b');
    expect(numeroCorto(undefined)).toBeUndefined();
  });
});

describe('textoParaCopiar', () => {
  it('empieza con FARO y trae usuario, negocio, operación, estado, Nº y motivo', () => {
    const texto = textoParaCopiar(
      {
        tipo: 'error',
        fecha: new Date(2026, 10, 22, 9, 5, 7).toISOString(),
        titulo: 'No se pudo guardar',
        mensajes: ['Ya existe un registro con esos datos.'],
        pantalla: '/seguridad/usuarios',
        operacion: 'POST /api/usuarios',
        estadoHttp: 409,
        idSolicitud: CUERPO_B9.idSolicitud,
      },
      { usuario: 'Ana Pérez', negocio: 'Tienda Ana' },
    );
    expect(texto.split('\n')).toEqual([
      'FARO — Error',
      'Fecha: 2026-11-22 09:05:07',
      'Usuario: Ana Pérez',
      'Negocio: Tienda Ana',
      'Pantalla: /seguridad/usuarios',
      'Operación: POST /api/usuarios',
      'Estado: 409',
      `Nº de solicitud: ${CUERPO_B9.idSolicitud}`,
      'Título: No se pudo guardar',
      'Motivo: Ya existe un registro con esos datos.',
    ]);
  });

  it('varios motivos van en lista', () => {
    const texto = textoParaCopiar({
      tipo: 'error',
      fecha: new Date().toISOString(),
      titulo: '',
      mensajes: ['uno', 'dos'],
      pantalla: '/',
    });
    expect(texto).toContain('Motivo:\n- uno\n- dos');
    expect(texto).not.toContain('Usuario:');
  });
});

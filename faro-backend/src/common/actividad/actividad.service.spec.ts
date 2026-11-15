import { Logger } from '@nestjs/common';
import { Repository } from 'typeorm';
import { ActividadService, rutaSinConsulta } from './actividad.service';
import { BitacoraActividad } from './bitacora-actividad.entity';

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

function servicio(insert: jest.Mock) {
  return new ActividadService({
    insert,
  } as unknown as Repository<BitacoraActividad>);
}

describe('ActividadService', () => {
  let error: jest.SpyInstance;
  beforeEach(() => {
    error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('guarda la ruta sin consulta y recorta lo largo', () => {
    const insert = jest.fn().mockResolvedValue(undefined);
    servicio(insert).registrar({
      metodo: 'POST',
      ruta: `/api/x${'y'.repeat(400)}?clave=secreta`,
      estadoHttp: 201,
      ip: 'i'.repeat(80),
      idSolicitud: ID,
    });
    const fila = insert.mock.calls[0][0];
    expect(fila.ruta).toHaveLength(300);
    expect(fila.ruta).not.toContain('secreta');
    expect(fila.ip).toHaveLength(64);
    expect(fila).toMatchObject({
      idNegocio: null,
      idUsuario: null,
      modulo: null,
      opcion: null,
      idSolicitud: ID,
    });
  });

  it('un insert que falla va al log con el Nº y no lanza', async () => {
    const insert = jest.fn().mockRejectedValue(new Error('base caída'));
    expect(() =>
      servicio(insert).registrar({
        metodo: 'GET',
        ruta: '/api/x',
        estadoHttp: 500,
        idSolicitud: ID,
      }),
    ).not.toThrow();
    await new Promise((r) => setImmediate(r));
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining(`[${ID}] No se pudo escribir`),
    );
  });

  it('un insert que lanza de forma síncrona tampoco sale', () => {
    const insert = jest.fn(() => {
      throw new Error('sin conexión');
    });
    expect(() =>
      servicio(insert).registrar({
        metodo: 'GET',
        ruta: '/api/x',
        estadoHttp: 404,
        idSolicitud: ID,
      }),
    ).not.toThrow();
    expect(error).toHaveBeenCalled();
  });

  it('rutaSinConsulta', () => {
    expect(rutaSinConsulta('/api/a?b=1')).toBe('/api/a');
    expect(rutaSinConsulta('/api/a')).toBe('/api/a');
  });
});

import {
  ArgumentsHost,
  BadRequestException,
  ForbiddenException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { ActividadService } from '../actividad/actividad.service';
import { NegocioIncorrectoError } from '../errors/negocio-incorrecto.error';
import { RequestConUsuario } from '../types/payload-token';
import { ExcepcionesFilter, MENSAJE_ERROR_INTERNO } from './excepciones.filter';

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

function ejecutar(
  excepcion: unknown,
  opciones: {
    request?: Partial<RequestConUsuario>;
    headersSent?: boolean;
    registrar?: jest.Mock;
  } = {},
) {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const request = {
    method: 'POST',
    originalUrl: '/api/prueba?clave=secreta',
    idSolicitud: ID,
    ip: '10.0.0.1',
    ...opciones.request,
  };
  const host = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({ status, headersSent: opciones.headersSent }),
    }),
  } as unknown as ArgumentsHost;
  const registrar = opciones.registrar ?? jest.fn();
  new ExcepcionesFilter({ registrar } as unknown as ActividadService).catch(
    excepcion,
    host,
  );
  return {
    status: status.mock.calls[0]?.[0] as number | undefined,
    cuerpo: json.mock.calls[0]?.[0],
    registrar,
  };
}

/** Un `QueryFailedError` como el que lanza TypeORM con Postgres. */
function errorPg(codigo: string, detalle = 'detalle interno') {
  const driverError = Object.assign(new Error(detalle), {
    code: codigo,
    constraint: 'uq_secreta',
    table: 'tabla_secreta',
    detail: 'Key (usuario)=(ana) already exists.',
  });
  return new QueryFailedError('INSERT …', [], driverError);
}

const PEDIDO = { idSolicitud: ID, metodo: 'POST', ruta: '/api/prueba' };

describe('ExcepcionesFilter', () => {
  let warn: jest.SpyInstance;
  let error: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('el detalle de la base va al log con el Nº, la tabla y la restricción; no a la respuesta', () => {
    ejecutar(errorPg('23505', 'duplicate key value violates uq_secreta'));
    const linea = warn.mock.calls[0][0] as string;
    expect(linea).toContain(`[${ID}] POST /api/prueba`);
    expect(linea).toContain('duplicate key value violates uq_secreta');
    expect(linea).toContain('tabla=tabla_secreta restricción=uq_secreta');
    ejecutar(new Error('boom'));
    expect(error).toHaveBeenCalledWith(
      `[${ID}] POST /api/prueba: boom`,
      expect.any(String),
    );
  });

  describe('HttpException: su respuesta más el Nº', () => {
    it.each([
      [new BadRequestException('Mes cerrado'), 400],
      [new NotFoundException('No existe'), 404],
      [new ServiceUnavailableException('La base de datos no responde'), 503],
    ])('%#', (excepcion, estado) => {
      const { status, cuerpo } = ejecutar(excepcion);
      expect(status).toBe(estado);
      expect(cuerpo).toEqual({
        ...(excepcion.getResponse() as object),
        ...PEDIDO,
      });
    });

    it('conserva message como arreglo (ValidationPipe)', () => {
      const excepcion = new BadRequestException(['a falta', 'b falta']);
      const { status, cuerpo } = ejecutar(excepcion);
      expect(status).toBe(400);
      expect(cuerpo.message).toEqual(['a falta', 'b falta']);
    });

    it('una respuesta de texto pasa a message', () => {
      const excepcion = new BadRequestException();
      jest.spyOn(excepcion, 'getResponse').mockReturnValue('Solo texto');
      expect(ejecutar(excepcion).cuerpo).toEqual({
        statusCode: 400,
        message: 'Solo texto',
        ...PEDIDO,
      });
    });

    it('la ruta va sin el texto de consulta', () => {
      const { cuerpo } = ejecutar(new NotFoundException());
      expect(cuerpo.ruta).toBe('/api/prueba');
      expect(JSON.stringify(cuerpo)).not.toContain('secreta');
    });
  });

  it('23505 (único) → 409', () => {
    const { status, cuerpo } = ejecutar(errorPg('23505'));
    expect(status).toBe(409);
    expect(cuerpo).toEqual({
      statusCode: 409,
      message: 'Ya existe un registro con esos datos.',
      error: 'Conflict',
      ...PEDIDO,
    });
  });

  it('23503 (FK) → 409', () => {
    const { status, cuerpo } = ejecutar(errorPg('23503'));
    expect(status).toBe(409);
    expect(cuerpo.error).toBe('Conflict');
  });

  it('23514 (CHECK) → 400', () => {
    const { status, cuerpo } = ejecutar(errorPg('23514'));
    expect(status).toBe(400);
    expect(cuerpo).toEqual({
      statusCode: 400,
      message: 'Los datos no cumplen una regla de validación.',
      error: 'Bad Request',
      ...PEDIDO,
    });
  });

  it.each(['23502', 'P0001', '22P02', '40P01'])(
    'otro código de Postgres (%s) → 500',
    (codigo) => {
      expect(ejecutar(errorPg(codigo)).status).toBe(500);
    },
  );

  it.each([
    ['un Error cualquiera', new Error('boom')],
    ['NegocioIncorrectoError', new NegocioIncorrectoError('cruce')],
    ['algo que no es Error', 'texto'],
    ['null', null],
  ])('%s → 500 que pide informar el Nº', (_texto, excepcion) => {
    const { status, cuerpo } = ejecutar(excepcion);
    expect(status).toBe(500);
    expect(cuerpo).toEqual({
      statusCode: 500,
      message: MENSAJE_ERROR_INTERNO,
      error: 'Internal Server Error',
      ...PEDIDO,
    });
  });

  it.each(['23505', '23503', '23514', 'P0001'])(
    'la respuesta de %s no filtra tabla, restricción ni detalle de la base',
    (codigo) => {
      const texto = JSON.stringify(ejecutar(errorPg(codigo)).cuerpo);
      expect(texto).not.toMatch(
        /tabla_secreta|uq_secreta|ana|detalle interno|INSERT/,
      );
    },
  );

  describe('bitácora de actividad', () => {
    it('registra el error con usuario, negocio, permiso, ruta sin consulta, IP y Nº', () => {
      const { registrar } = ejecutar(new ForbiddenException(), {
        request: {
          usuarioActual: { idUsuario: 7, idNegocio: 3, versionSesion: 0 },
          permisoVerificado: { modulo: 'usuarios', opcion: 'crear' },
        },
      });
      expect(registrar).toHaveBeenCalledWith({
        idNegocio: 3,
        idUsuario: 7,
        metodo: 'POST',
        ruta: '/api/prueba',
        modulo: 'usuarios',
        opcion: 'crear',
        estadoHttp: 403,
        ip: '10.0.0.1',
        idSolicitud: ID,
      });
    });

    it('sin sesión: usuario y negocio vacíos', () => {
      const { registrar } = ejecutar(new NotFoundException());
      expect(registrar.mock.calls[0][0]).toMatchObject({
        idNegocio: undefined,
        idUsuario: undefined,
        estadoHttp: 404,
      });
    });

    it('si registrar lanza, la respuesta sale igual y el fallo va al log', () => {
      const registrar = jest.fn(() => {
        throw new Error('bitácora caída');
      });
      const { status, cuerpo } = ejecutar(new NotFoundException('No existe'), {
        registrar,
      });
      expect(status).toBe(404);
      expect(cuerpo.message).toBe('No existe');
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining('bitácora caída'),
      );
    });
  });

  it('con la respuesta ya enviada no escribe otra, pero registra', () => {
    const { status, registrar } = ejecutar(new Error('tarde'), {
      headersSent: true,
    });
    expect(status).toBeUndefined();
    expect(registrar).toHaveBeenCalled();
  });
});

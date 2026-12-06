import { BadRequestException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { exigirReenvio, registrarConClave } from './envio-con-clave';

const violacion = (constraint: string) =>
  new QueryFailedError(
    'INSERT',
    [],
    Object.assign(new Error('duplicada'), { code: '23505', constraint }),
  );

describe('registrarConClave (decisiones 119, 209 y 212)', () => {
  const restriccion = 'uq_gasto_clave_envio';

  it('sin clave, solo registra (no busca)', async () => {
    const buscar = jest.fn();
    expect(
      await registrarConClave({
        claveEnvio: undefined,
        restriccion,
        buscar,
        registrar: () => Promise.resolve(7),
      }),
    ).toEqual({ id: 7, repetido: false });
    expect(buscar).not.toHaveBeenCalled();
  });

  it('una clave guardada se devuelve sin registrar', async () => {
    const registrar = jest.fn();
    expect(
      await registrarConClave({
        claveEnvio: 'k',
        restriccion,
        buscar: () => Promise.resolve(3),
        registrar,
      }),
    ).toEqual({ id: 3, repetido: true });
    expect(registrar).not.toHaveBeenCalled();
  });

  it('si el registro falla y la clave ya está, devuelve lo guardado (cualquier error)', async () => {
    const buscar = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(9);
    expect(
      await registrarConClave({
        claveEnvio: 'k',
        restriccion,
        buscar,
        registrar: () =>
          Promise.reject(new BadRequestException('No hay stock suficiente')),
      }),
    ).toEqual({ id: 9, repetido: true });
  });

  it('si el registro falla y la clave no está, el error sale tal cual; el 23505 de esa restricción es un bug', async () => {
    const error = new BadRequestException('Monto inválido');
    await expect(
      registrarConClave({
        claveEnvio: 'k',
        restriccion,
        buscar: () => Promise.resolve(null),
        registrar: () => Promise.reject(error),
      }),
    ).rejects.toBe(error);
    await expect(
      registrarConClave({
        claveEnvio: 'k',
        restriccion,
        buscar: () => Promise.resolve(null),
        registrar: () => Promise.reject(violacion(restriccion)),
      }),
    ).rejects.toThrow(/no se encontró su documento/);
    const otra = violacion('uq_gasto_numero');
    await expect(
      registrarConClave({
        claveEnvio: 'k',
        restriccion,
        buscar: () => Promise.resolve(null),
        registrar: () => Promise.reject(otra),
      }),
    ).rejects.toBe(otra);
  });

  it('exigirReenvio: mismo usuario y mismo tipo, o 400', () => {
    expect(() =>
      exigirReenvio({ usuarioRegistro: 4 }, 4, true, 'otra'),
    ).not.toThrow();
    expect(() =>
      exigirReenvio({ usuarioRegistro: 4 }, 5, true, 'otra'),
    ).toThrow(BadRequestException);
    expect(() =>
      exigirReenvio({ usuarioRegistro: 4 }, 4, false, 'otra'),
    ).toThrow('otra');
  });
});

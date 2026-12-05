import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { RelojFijo } from '@common/reloj/reloj-fijo';
import { RequestContextService } from '@common/services/request-context.service';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { Periodo } from '../entities/periodo.entity';
import { PeriodoService } from './periodo.service';

describe('PeriodoService.asegurarAbierto', () => {
  const contexto = new RequestContextService();
  const periodoAbierto = {
    idPeriodo: 9,
    anio: 2026,
    mes: 4,
    estado: 'ABIERTO',
  };

  function armar(opciones: {
    ultimoCerrado?: Partial<Periodo> | null;
    periodo?: Partial<Periodo> | null;
  }) {
    const query = jest.fn().mockResolvedValue([]);
    const leerNegocio = jest
      .fn()
      .mockResolvedValue({ idNegocio: 1, fechaInicio: '2026-02-01' });
    const manager = {
      getRepository: () => ({ findOne: leerNegocio }),
      query,
    } as unknown as EntityManager;
    const findOne = jest.fn((o: { where: { estado?: string } }) =>
      Promise.resolve(
        o.where.estado === 'CERRADO'
          ? (opciones.ultimoCerrado ?? null)
          : opciones.periodo === undefined
            ? periodoAbierto
            : opciones.periodo,
      ),
    );
    const negocios = {
      para: () => ({ findOne }),
    } as unknown as NegocioRepositoryFactory;
    const servicio = new PeriodoService(
      negocios,
      contexto,
      new RelojFijo('2026-05-15'),
    );
    return { servicio, manager, query, findOne, leerNegocio };
  }

  const conNegocio = <T>(fn: () => Promise<T>) =>
    contexto.ejecutarConContexto({ idNegocio: 1, idUsuario: 5 }, fn);

  it('sin negocio en el contexto → 403 y no consulta', async () => {
    const { servicio, manager, query } = armar({});
    await expect(
      servicio.asegurarAbierto(manager, '2026-04-10'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    ['futura', '2026-05-16'],
    ['anterior a fecha_inicio', '2026-01-31'],
    ['formato inválido', '2026-02-30'],
  ])('fecha %s → 400 sin insertar el periodo', async (_t, fecha) => {
    const { servicio, manager, query } = armar({});
    await expect(
      conNegocio(() => servicio.asegurarAbierto(manager, fecha)),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('mes detrás del último cerrado → 400 sin insertar', async () => {
    const { servicio, manager, query } = armar({
      ultimoCerrado: { anio: 2026, mes: 3 },
    });
    await expect(
      conNegocio(() => servicio.asegurarAbierto(manager, '2026-02-15')),
    ).rejects.toThrow('El mes 02/2026 está cerrado');
    expect(query).not.toHaveBeenCalled();
  });

  it('fecha válida: inserta con ON CONFLICT y bloquea con FOR SHARE', async () => {
    const { servicio, manager, query, findOne } = armar({});
    const periodo = await conNegocio(() =>
      servicio.asegurarAbierto(manager, '2026-04-10'),
    );
    expect(periodo).toBe(periodoAbierto);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT (id_negocio, anio, mes) DO NOTHING'),
      [1, 2026, 4, 5],
    );
    expect(findOne).toHaveBeenLastCalledWith({
      where: { anio: 2026, mes: 4 },
      lock: { mode: 'pessimistic_read' },
    });
  });

  it('lee el negocio con FOR SHARE: el cambio de régimen espera a los documentos (decisión 190)', async () => {
    const { servicio, manager, leerNegocio } = armar({});
    await conNegocio(() => servicio.asegurarAbierto(manager, '2026-04-10'));
    expect(leerNegocio).toHaveBeenCalledWith({
      where: { idNegocio: 1 },
      lock: { mode: 'pessimistic_read' },
    });
  });

  it('el periodo se cerró entre la validación y el bloqueo → 400', async () => {
    const { servicio, manager } = armar({
      periodo: { ...periodoAbierto, estado: 'CERRADO' },
    });
    await expect(
      conNegocio(() => servicio.asegurarAbierto(manager, '2026-04-10')),
    ).rejects.toThrow('El mes 04/2026 está cerrado');
  });
});

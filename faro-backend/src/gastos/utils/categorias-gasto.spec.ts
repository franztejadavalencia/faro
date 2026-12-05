import {
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Cuenta } from '@contabilidad/entities/cuenta.entity';
import { CategoriaGasto } from '../entities/categoria-gasto.entity';
import {
  crearCategoriaGasto,
  MAX_CATEGORIAS_GASTO,
  siguienteNumeroSubcuenta,
} from './categorias-gasto';

describe('siguienteNumeroSubcuenta', () => {
  it('empieza en 1 sin subcuentas', () => {
    expect(siguienteNumeroSubcuenta('5.2.1', [])).toBe(1);
  });

  it('toma el mayor + 1, aunque falte alguno intermedio', () => {
    expect(siguienteNumeroSubcuenta('5.2.1', ['5.2.1.01', '5.2.1.05'])).toBe(6);
  });

  it('ignora códigos de otra cuenta y los que no son número', () => {
    expect(
      siguienteNumeroSubcuenta('5.2.1', ['5.2.2.09', '5.2.1.xx', '5.2.1.02']),
    ).toBe(3);
  });
});

/** `manager` falso: solo lo que usa `crearCategoriaGasto`. */
function manager(opciones: {
  padre?: Partial<Cuenta> | null;
  hijas?: string[];
  nombreRepetido?: boolean;
}) {
  const padre =
    opciones.padre === undefined
      ? { idCuenta: 7, codigo: '5.2.1' }
      : opciones.padre;
  const cuentas = {
    findOne: jest.fn().mockResolvedValue(padre),
    find: jest
      .fn()
      .mockResolvedValue((opciones.hijas ?? []).map((codigo) => ({ codigo }))),
    create: jest.fn((x: object) => x),
    save: jest.fn((x: object) => Promise.resolve({ ...x, idCuenta: 99 })),
  };
  const categorias = {
    create: jest.fn((x: object) => x),
    save: jest.fn((x: object) =>
      Promise.resolve({ ...x, idCategoriaGasto: 1 }),
    ),
    createQueryBuilder: jest.fn(() => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getExists: jest.fn().mockResolvedValue(!!opciones.nombreRepetido),
      };
      return qb;
    }),
  };
  const m = {
    getRepository: jest.fn((entidad: unknown) =>
      entidad === Cuenta ? cuentas : categorias,
    ),
  } as unknown as EntityManager;
  return { m, cuentas, categorias };
}

describe('crearCategoriaGasto', () => {
  it('bloquea la agrupadora, crea 5.2.1.NN y la vincula a la categoría', async () => {
    const { m, cuentas, categorias } = manager({ hijas: ['5.2.1.01'] });
    const creada = await crearCategoriaGasto(m, 3, ' Publicidad ');

    expect(cuentas.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
    );
    expect(cuentas.create).toHaveBeenCalledWith(
      expect.objectContaining({
        idNegocio: 3,
        codigo: '5.2.1.02',
        nombre: 'Publicidad',
        tipo: 'GASTO',
        naturaleza: 'DEUDORA',
        usaAuxiliarProducto: false,
        codigoSistema: null,
        idCuentaPadre: 7,
      }),
    );
    expect(categorias.create).toHaveBeenCalledWith({
      idNegocio: 3,
      nombre: 'Publicidad',
      idCuenta: 99,
    });
    expect(creada.idCategoriaGasto).toBe(1);
    expect(m.getRepository).toHaveBeenCalledWith(CategoriaGasto);
  });

  it('rellena el número a dos dígitos', async () => {
    const { m, cuentas } = manager({});
    await crearCategoriaGasto(m, 3, 'Una');
    expect(cuentas.create).toHaveBeenCalledWith(
      expect.objectContaining({ codigo: '5.2.1.01' }),
    );
  });

  it('con 99 subcuentas ya no deja crear otra (409)', async () => {
    const hijas = Array.from(
      { length: MAX_CATEGORIAS_GASTO },
      (_, i) => `5.2.1.${String(i + 1).padStart(2, '0')}`,
    );
    const { m } = manager({ hijas });
    await expect(crearCategoriaGasto(m, 3, 'Otra más')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('un nombre repetido entre las activas da 409 y no crea la cuenta', async () => {
    const { m, cuentas } = manager({ nombreRepetido: true });
    await expect(crearCategoriaGasto(m, 3, 'Sueldos')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(cuentas.save).not.toHaveBeenCalled();
  });

  it('sin la agrupadora, el negocio está mal registrado (500)', async () => {
    const { m } = manager({ padre: null });
    await expect(crearCategoriaGasto(m, 3, 'X')).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });
});

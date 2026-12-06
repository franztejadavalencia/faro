import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { conUsuarioAnulacion } from './usuario-anulacion';

describe('conUsuarioAnulacion', () => {
  function armar() {
    const ids: unknown[] = [];
    const getMany = jest.fn(() =>
      Promise.resolve([
        {
          idUsuario: 7,
          persona: { nombre: 'Ana', paterno: 'Rojas', materno: null },
        },
      ]),
    );
    const qb = {
      innerJoinAndSelect: () => qb,
      andWhere: (_sql: string, p: { ids: unknown }) => {
        ids.push(p.ids);
        return qb;
      },
      getMany,
    };
    const negocios = {
      para: () => ({ createQueryBuilder: () => qb }),
    } as unknown as NegocioRepositoryFactory;
    return { negocios, ids, getMany };
  }

  it('una sola consulta con los ids sin repetir; el nombre completo de la persona', async () => {
    const { negocios, ids, getMany } = armar();
    const mapa = await conUsuarioAnulacion(negocios, [
      { usuarioAnulacion: 7 },
      { usuarioAnulacion: null },
      { usuarioAnulacion: 7 },
    ]);
    expect(getMany).toHaveBeenCalledTimes(1);
    expect(ids).toEqual([[7]]);
    expect(mapa.get(7)).toEqual({ idUsuario: 7, nombre: 'Ana Rojas' });
  });

  it('sin anulados no consulta', async () => {
    const { negocios, getMany } = armar();
    expect(
      (await conUsuarioAnulacion(negocios, [{ usuarioAnulacion: null }])).size,
    ).toBe(0);
    expect(getMany).not.toHaveBeenCalled();
  });
});

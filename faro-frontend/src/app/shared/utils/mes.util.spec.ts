import {
  indiceDeMes,
  mesActualEnLaPaz,
  mesDeIndice,
  mesDeTexto,
  opcionDeMes,
} from './mes.util';

describe('mes.util', () => {
  it('el mes de hoy es el de La Paz: a las 23:30 del 31 de diciembre en La Paz ya es diciembre aunque en UTC sea enero', () => {
    expect(mesActualEnLaPaz(new Date('2027-01-01T03:30:00Z'))).toEqual({
      anio: 2026,
      mes: 12,
    });
    expect(mesActualEnLaPaz(new Date('2027-01-01T04:00:00Z'))).toEqual({
      anio: 2027,
      mes: 1,
    });
  });

  it('el índice lineal va y vuelve, también en el cambio de año', () => {
    const m = { anio: 2026, mes: 12 };
    expect(mesDeIndice(indiceDeMes(m) + 1)).toEqual({ anio: 2027, mes: 1 });
    expect(mesDeIndice(indiceDeMes({ anio: 2027, mes: 1 }) - 1)).toEqual(m);
  });

  it('lee AAAA-MM y AAAA-MM-DD, y rechaza lo demás', () => {
    expect(mesDeTexto('2026-11')).toEqual({ anio: 2026, mes: 11 });
    expect(mesDeTexto('2026-11-01')).toEqual({ anio: 2026, mes: 11 });
    expect(mesDeTexto('2026-13-01')).toBeNull();
    expect(mesDeTexto('noviembre')).toBeNull();
  });

  it('da el día 1 y el nombre con mayúscula', () => {
    expect(opcionDeMes({ anio: 2026, mes: 11 })).toEqual({
      valor: '2026-11-01',
      etiqueta: 'Noviembre de 2026',
    });
  });
});

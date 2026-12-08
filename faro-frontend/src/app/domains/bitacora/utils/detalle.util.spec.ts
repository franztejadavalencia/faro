import { paresDeDetalle } from './detalle.util';

describe('paresDeDetalle', () => {
  it('sin datos no hay pares', () => {
    expect(paresDeDetalle(null)).toEqual([]);
    expect(paresDeDetalle(undefined)).toEqual([]);
    expect(paresDeDetalle({})).toEqual([]);
  });

  it('todo sale como texto', () => {
    expect(
      paresDeDetalle({ mes: '2026-11', total: 3, activo: true, nulo: null }),
    ).toEqual([
      { clave: 'mes', valor: '2026-11' },
      { clave: 'total', valor: '3' },
      { clave: 'activo', valor: 'true' },
      { clave: 'nulo', valor: '—' },
    ]);
  });

  it('aplana los objetos con clave.subclave y une las listas con comas', () => {
    expect(
      paresDeDetalle({
        actor: { tipo: 'PLATAFORMA', id: 1 },
        activados: ['a|ver', 'b|ver'],
        vacia: [],
      }),
    ).toEqual([
      { clave: 'actor.tipo', valor: 'PLATAFORMA' },
      { clave: 'actor.id', valor: '1' },
      { clave: 'activados', valor: 'a|ver, b|ver' },
      { clave: 'vacia', valor: '—' },
    ]);
  });

  it('corta en el tercer nivel y deja el resto como JSON', () => {
    const pares = paresDeDetalle({ a: { b: { c: { d: 1 } } } });
    expect(pares).toEqual([{ clave: 'a.b.c', valor: '{"d":1}' }]);
  });

  it('un texto con marcas HTML queda como texto, sin tocarlo', () => {
    expect(paresDeDetalle({ motivo: '<b>hola</b>' })[0].valor).toBe(
      '<b>hola</b>',
    );
  });
});

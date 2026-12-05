import { errorDeOrdenDeFecha, fechaDeAnulacion } from './orden-fechas';

describe('errorDeOrdenDeFecha (decisión 54)', () => {
  const leche = { nombre: 'Leche', fechaUltimoMovimiento: '2026-10-12' };

  it.each([
    [
      'sin movimientos',
      '2026-10-01',
      { nombre: 'Pan', fechaUltimoMovimiento: null },
    ],
    ['el mismo día', '2026-10-12', leche],
    ['un día después', '2026-10-13', leche],
  ])('%s: pasa', (_caso, fecha, producto) => {
    expect(errorDeOrdenDeFecha(fecha, producto)).toBeNull();
  });

  it('un día antes: el mensaje de spec §5.2', () => {
    expect(errorDeOrdenDeFecha('2026-10-11', leche)).toBe(
      'El producto «Leche» ya tiene movimientos con fecha 12/10/2026; registre esta operación con esa fecha o una posterior.',
    );
  });
});

describe('fechaDeAnulacion (decisión 55)', () => {
  it('sin movimientos posteriores: la del original', () => {
    expect(fechaDeAnulacion('2026-11-10', ['2026-11-10', null])).toEqual({
      fecha: '2026-11-10',
      error: null,
    });
  });

  it('con un movimiento posterior en el mes: la de ese movimiento', () => {
    expect(
      fechaDeAnulacion('2026-11-10', ['2026-11-08', '2026-11-20']),
    ).toEqual({
      fecha: '2026-11-20',
      error: null,
    });
  });

  it('si cae en otro mes: el 400 que sugiere el ajuste de inventario', () => {
    const { fecha, error } = fechaDeAnulacion('2026-11-10', ['2026-12-02']);
    expect(fecha).toBe('2026-12-02');
    expect(error).toContain('02/12/2026');
    expect(error).toContain('(11/2026)');
    expect(error).toContain('ajuste de inventario');
  });
});

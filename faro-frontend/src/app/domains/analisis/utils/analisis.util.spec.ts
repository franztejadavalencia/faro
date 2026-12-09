import { ProductoResultado } from '../models/analisis.model';
import {
  cantidadCorta,
  compararMontos,
  estadoLegible,
  filtrarProductos,
  hablaDelProrrateo,
  lineasDeProductos,
  montoEscalado,
  ordenarProductos,
  porcentajeLegible,
  resultadoLegible,
} from './analisis.util';

const producto = (
  idProducto: number,
  codigo: string,
  nombre: string,
  extra: Partial<ProductoResultado> = {},
): ProductoResultado => ({
  idProducto,
  codigo,
  nombre,
  idLinea: 1,
  linea: 'Lácteos',
  unidades: '1.000',
  ventaNeta: '0.00',
  gastoAsignado: '0.00',
  resultado: 'NEUTRO',
  ...extra,
});

describe('analisis.util', () => {
  describe('compararMontos (sin aritmética de montos)', () => {
    it('ordena por valor, con signo, y no como texto', () => {
      expect(compararMontos('9.00', '10.00')).toBe(-1);
      expect(compararMontos('10.00', '9.00')).toBe(1);
      expect(compararMontos('-5.00', '-50.00')).toBe(1);
      expect(compararMontos('-0.01', '0.00')).toBe(-1);
      expect(compararMontos('1.50', '1.5000')).toBe(0);
    });

    it('un monto grande no pierde precisión', () => {
      expect(compararMontos('999999999999.99', '999999999999.98')).toBe(1);
    });

    it('lo que no es un monto vale 0', () => {
      expect(montoEscalado(undefined)).toBe(0n);
      expect(montoEscalado('abc')).toBe(0n);
      expect(compararMontos(undefined, '-1.00')).toBe(1);
    });
  });

  describe('ordenarProductos', () => {
    const leche = producto(1, 'L1', 'Leche', {
      ventaNeta: '588.00',
      utilidadNeta: '-70.71',
    });
    const pan = producto(2, 'P1', 'Pan', {
      ventaNeta: '90.00',
      utilidadNeta: '40.00',
    });
    const azucar = producto(3, 'A1', 'Azúcar', {
      ventaNeta: '300.00',
      utilidadNeta: '-225.00',
    });
    const todos = [pan, azucar, leche];

    it('por venta neta, de mayor a menor', () => {
      expect(ordenarProductos(todos, 'VENTA').map((p) => p.nombre)).toEqual([
        'Leche',
        'Azúcar',
        'Pan',
      ]);
    });

    it('por utilidad: la mayor primero o la menor primero (la que más pierde)', () => {
      expect(
        ordenarProductos(todos, 'UTILIDAD_MAYOR').map((p) => p.nombre),
      ).toEqual(['Pan', 'Leche', 'Azúcar']);
      expect(
        ordenarProductos(todos, 'UTILIDAD_MENOR').map((p) => p.nombre),
      ).toEqual(['Azúcar', 'Leche', 'Pan']);
    });

    it('por nombre, en español', () => {
      expect(ordenarProductos(todos, 'NOMBRE').map((p) => p.nombre)).toEqual([
        'Azúcar',
        'Leche',
        'Pan',
      ]);
    });

    it('no cambia la lista original', () => {
      const antes = todos.map((p) => p.nombre);
      ordenarProductos(todos, 'NOMBRE');
      expect(todos.map((p) => p.nombre)).toEqual(antes);
    });
  });

  it('filtra por código o nombre sin tildes y por línea', () => {
    const lista = [
      producto(1, 'L1', 'Leche'),
      producto(2, 'A1', 'Azúcar', { idLinea: 2, linea: 'Abarrotes' }),
      producto(3, 'AC', 'Aceite', { idLinea: 2, linea: 'Abarrotes' }),
    ];
    expect(
      filtrarProductos(lista, 'AZUCAR', null).map((p) => p.idProducto),
    ).toEqual([2]);
    expect(
      filtrarProductos(lista, 'l1', null).map((p) => p.idProducto),
    ).toEqual([1]);
    expect(filtrarProductos(lista, '', 2).map((p) => p.idProducto)).toEqual([
      2, 3,
    ]);
    expect(filtrarProductos(lista, 'ac', 2).map((p) => p.idProducto)).toEqual([
      3,
    ]);
    expect(filtrarProductos(lista, 'zzz', null)).toEqual([]);
  });

  it('saca las líneas de los productos, sin repetir y por nombre', () => {
    const lista = [
      producto(1, 'L1', 'Leche'),
      producto(2, 'A1', 'Azúcar', { idLinea: 2, linea: 'Abarrotes' }),
      producto(3, 'Q1', 'Queso'),
    ];
    expect(lineasDeProductos(lista)).toEqual([
      { idLinea: 2, nombre: 'Abarrotes' },
      { idLinea: 1, nombre: 'Lácteos' },
    ]);
  });

  it('las cantidades van sin ceros de más y con coma', () => {
    expect(cantidadCorta('588.000')).toBe('588');
    expect(cantidadCorta('2.500')).toBe('2,5');
    expect(cantidadCorta('0.125')).toBe('0,125');
    expect(cantidadCorta(null)).toBe('—');
    expect(cantidadCorta('x')).toBe('—');
  });

  it('el porcentaje va con coma y el símbolo; sin valor, una raya', () => {
    expect(porcentajeLegible('32.50')).toBe('32,50 %');
    expect(porcentajeLegible('-4.20')).toBe('-4,20 %');
    expect(porcentajeLegible(null)).toBe('—');
    expect(porcentajeLegible(undefined)).toBe('—');
  });

  it('el resultado y el estado llevan texto e ícono', () => {
    expect(resultadoLegible('GANA')).toEqual({
      texto: 'Gana',
      icono: 'trending_up',
    });
    expect(resultadoLegible('PIERDE').texto).toBe('Pierde');
    expect(resultadoLegible('NEUTRO').texto).toBe('Neutro');
    expect(estadoLegible('CERRADO').texto).toBe('Cerrado');
    expect(estadoLegible('PRELIMINAR').texto).toBe('Vista preliminar');
    for (const e of ['CERRADO', 'PRELIMINAR'] as const) {
      expect(estadoLegible(e).icono).not.toBe('');
    }
  });

  it('detecta un aviso que habla del prorrateo', () => {
    expect(
      hablaDelProrrateo([
        'El reparto manual por línea no suma 100: el gasto quedó sin asignar.',
      ]),
    ).toBeTrue();
    expect(hablaDelProrrateo(['Hay ventas sin costo.'])).toBeFalse();
    expect(hablaDelProrrateo([])).toBeFalse();
  });
});

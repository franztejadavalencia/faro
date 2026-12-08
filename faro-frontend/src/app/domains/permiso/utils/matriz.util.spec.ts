import { ModuloMatriz } from '../models/rol.model';
import {
  claveDePar,
  columnasDe,
  filasDe,
  mismosPares,
  paresActivos,
  permisosDeClaves,
} from './matriz.util';

const opcion = (codigo: string, activo = false) => ({
  codigo,
  nombre: codigo.toUpperCase(),
  activo,
});
const MODULOS: ModuloMatriz[] = [
  {
    codigo: 'pos',
    nombre: 'POS',
    grupo: 'Ventas',
    opciones: [opcion('ver', true), opcion('crear', true)],
  },
  {
    codigo: 'ventas',
    nombre: 'Ventas',
    grupo: 'Ventas',
    opciones: [opcion('ver'), opcion('anular'), opcion('ver_costos', true)],
  },
  {
    codigo: 'gastos',
    nombre: 'Gastos',
    grupo: null,
    opciones: [opcion('ver'), opcion('rara')],
  },
];

describe('matriz de permisos (util)', () => {
  it('las columnas son la unión de las opciones en el orden de ACCION, con las desconocidas al final', () => {
    expect(columnasDe(MODULOS).map((c) => c.codigo)).toEqual([
      'ver',
      'crear',
      'anular',
      'ver_costos',
      'rara',
    ]);
  });

  it('un encabezado por grupo y los módulos de nivel superior sin encabezado', () => {
    expect(
      filasDe(MODULOS).map((f) =>
        f.tipo === 'grupo' ? `G:${f.nombre}` : f.modulo.codigo,
      ),
    ).toEqual(['G:Ventas', 'pos', 'ventas', 'gastos']);
  });

  it('los pares activos salen como `modulo|opcion`', () => {
    expect([...paresActivos(MODULOS)].sort()).toEqual([
      'pos|crear',
      'pos|ver',
      'ventas|ver_costos',
    ]);
  });

  it('el cuerpo del PUT es el conjunto completo y en orden estable', () => {
    const claves = new Set([
      claveDePar('pos', 'ver'),
      claveDePar('gastos', 'ver'),
    ]);
    expect(permisosDeClaves(claves)).toEqual([
      { modulo: 'gastos', opcion: 'ver' },
      { modulo: 'pos', opcion: 'ver' },
    ]);
    expect(permisosDeClaves(new Set())).toEqual([]);
  });

  it('compara conjuntos sin importar el orden', () => {
    expect(mismosPares(new Set(['a', 'b']), new Set(['b', 'a']))).toBeTrue();
    expect(mismosPares(new Set(['a']), new Set(['a', 'b']))).toBeFalse();
    expect(mismosPares(new Set(['a', 'c']), new Set(['a', 'b']))).toBeFalse();
  });
});

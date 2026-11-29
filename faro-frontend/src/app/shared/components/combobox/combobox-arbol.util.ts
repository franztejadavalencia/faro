import { TextUtil } from '@shared/utils/text.util';

import { COMBOBOX_TOPE_OPCIONES } from './combobox.util';

/** Tipo de nodo: los componentes dan estructura; los ítems cuelgan de un componente. */
export type ComboboxArbolTipo = 'componente' | 'item';

/**
 * Nivel que se elige: el resto de los nodos solo da contexto (D2). En `mixto`
 * (SPEC-25) se eligen componentes e ítems, y el valor es la clave del nodo.
 */
export type ComboboxArbolNivel = ComboboxArbolTipo | 'mixto';

/**
 * Nodo ya armado del combobox de árbol (SPEC-23 P1, P2). `origen` es el modelo
 * original: `opcionElegida` lo emite y las pantallas lo reciben como antes.
 */
export interface ComboboxArbolNodo<T = unknown> {
  /** Id del valor (id del ítem o del componente); se repite entre tipos. */
  id: unknown;
  /** Id del componente padre; `null` en la raíz. */
  idPadre: unknown;
  tipo: ComboboxArbolTipo;
  codigo?: string | null;
  texto: string;
  origen: T;
}

/** Cómo leer cada modelo al armar los nodos. */
export interface ExtractoresArbol<C, I> {
  componente: {
    id: (c: C) => unknown;
    idPadre: (c: C) => unknown;
    texto: (c: C) => string;
    /** Opcional: código corto del componente (p. ej. la sigla de una unidad). */
    codigo?: (c: C) => string | null | undefined;
  };
  item?: {
    id: (i: I) => unknown;
    idComponente: (i: I) => unknown;
    codigo: (i: I) => string | null | undefined;
    texto: (i: I) => string;
  };
}

/**
 * Arma los nodos de un árbol de componentes e ítems. Primero van los
 * componentes y luego los ítems, cada grupo en el orden recibido: las pantallas
 * entregan las listas ya ordenadas.
 */
export function armarNodosArbol<C, I = never>(
  componentes: readonly C[],
  items: readonly I[],
  extractores: ExtractoresArbol<C, I>,
): ComboboxArbolNodo<C | I>[] {
  const nodos: ComboboxArbolNodo<C | I>[] = componentes.map((c) => ({
    id: extractores.componente.id(c),
    idPadre: extractores.componente.idPadre(c) ?? null,
    tipo: 'componente',
    codigo: extractores.componente.codigo?.(c),
    texto: extractores.componente.texto(c),
    origen: c,
  }));
  const item = extractores.item;
  if (item) {
    for (const i of items) {
      nodos.push({
        id: item.id(i),
        idPadre: item.idComponente(i),
        tipo: 'item',
        codigo: item.codigo(i),
        texto: item.texto(i),
        origen: i,
      });
    }
  }
  return nodos;
}

/** Fila del panel: un nodo con su profundidad y su estado de apertura. */
export interface FilaArbol<T> {
  nodo: ComboboxArbolNodo<T>;
  /** Clave única del nodo (el id se repite entre componentes e ítems). */
  clave: string;
  profundidad: number;
  tieneHijos: boolean;
  abierto: boolean;
  /** Nombres de los componentes que lo contienen, de la raíz al padre. */
  ruta: string[];
}

export interface IndiceArbol<T> {
  /** Raíces: sin padre, o con un padre que no está en el árbol. */
  raices: string[];
  nodo: Map<string, ComboboxArbolNodo<T>>;
  hijos: Map<string, string[]>;
  padre: Map<string, string>;
  profundidad: Map<string, number>;
  ruta: Map<string, string[]>;
}

export const claveArbol = (tipo: ComboboxArbolTipo, id: unknown): string =>
  `${tipo}:${String(id)}`;

/**
 * Indexa los nodos. Con `nivel = 'item'` se quitan los componentes sin ítems
 * debajo (ramas vacías); con `nivel = 'componente'` se ignoran los ítems; con
 * `nivel = 'mixto'` se usan todos y los componentes vacíos quedan (P2).
 */
export function indexarArbol<T>(
  nodos: readonly ComboboxArbolNodo<T>[],
  nivel: ComboboxArbolNivel,
): IndiceArbol<T> {
  const usados = nodos.filter(
    (n) => nivel !== 'componente' || n.tipo === 'componente',
  );
  const porClave = new Map(usados.map((n) => [claveArbol(n.tipo, n.id), n]));
  const padreDe = (n: ComboboxArbolNodo<T>): string | null => {
    if (n.idPadre == null) return null;
    const clave = claveArbol('componente', n.idPadre);
    return porClave.has(clave) ? clave : null;
  };

  const hijos = new Map<string, string[]>();
  const padre = new Map<string, string>();
  const raices: string[] = [];
  for (const n of usados) {
    const clave = claveArbol(n.tipo, n.id);
    const p = padreDe(n);
    if (p === null || p === clave) {
      raices.push(clave);
      continue;
    }
    padre.set(clave, p);
    hijos.set(p, [...(hijos.get(p) ?? []), clave]);
  }

  // Ramas sin ítems: fuera, para que el contexto no muestre carpetas vacías.
  const conItems = new Set<string>();
  if (nivel === 'item') {
    for (const n of usados) {
      if (n.tipo !== 'item') continue;
      let clave: string | undefined = claveArbol(n.tipo, n.id);
      while (clave !== undefined && !conItems.has(clave)) {
        conItems.add(clave);
        clave = padre.get(clave);
      }
    }
  }
  const vive = (clave: string) => nivel !== 'item' || conItems.has(clave);

  const nodo = new Map<string, ComboboxArbolNodo<T>>();
  const profundidad = new Map<string, number>();
  const ruta = new Map<string, string[]>();
  const hijosVivos = new Map<string, string[]>();
  const raicesVivas: string[] = [];
  const visitar = (clave: string, nivelActual: number, camino: string[]) => {
    const actual = porClave.get(clave)!;
    nodo.set(clave, actual);
    profundidad.set(clave, nivelActual);
    ruta.set(clave, camino);
    const propios = (hijos.get(clave) ?? []).filter(vive);
    if (propios.length) hijosVivos.set(clave, propios);
    const siguiente =
      actual.tipo === 'componente'
        ? [...camino, actual.codigo || actual.texto]
        : camino;
    for (const h of propios) visitar(h, nivelActual + 1, siguiente);
  };
  for (const r of raices.filter(vive)) {
    raicesVivas.push(r);
    visitar(r, 0, []);
  }
  const padreVivo = new Map([...padre].filter(([k]) => nodo.has(k)));
  return {
    raices: raicesVivas,
    nodo,
    hijos: hijosVivos,
    padre: padreVivo,
    profundidad,
    ruta,
  };
}

/** Claves de la rama del nodo: él y todos sus antecesores. */
export function ramaDe<T>(indice: IndiceArbol<T>, clave: string): string[] {
  const rama: string[] = [];
  let actual: string | undefined = clave;
  while (actual !== undefined) {
    rama.push(actual);
    actual = indice.padre.get(actual);
  }
  return rama;
}

export interface FilasArbol<T> {
  filas: FilaArbol<T>[];
  /** Hay más filas que el tope («Escriba para ver más»). */
  hayMas: boolean;
}

/**
 * Filas visibles del panel, aplanadas con su profundidad.
 * - Sin texto: solo se baja por los nodos de `abiertos`.
 * - Con texto: coinciden por código y descripción (sin tildes ni mayúsculas); se
 *   ven las coincidencias con sus antecesores y, si coincide un componente,
 *   todo lo que contiene (`lenient` de PrimeNG). Las ramas empiezan abiertas y
 *   `cerrados` (las que el usuario cerró desde que cambió el texto) se pliegan.
 */
export function filasDelArbol<T>(
  indice: IndiceArbol<T>,
  abiertos: ReadonlySet<string>,
  texto: string,
  tope = COMBOBOX_TOPE_OPCIONES,
  cerrados: ReadonlySet<string> = new Set(),
): FilasArbol<T> {
  const buscado = TextUtil.normalize(texto);
  const filas: FilaArbol<T>[] = [];
  let hayMas = false;

  const coincide = (clave: string): boolean => {
    const n = indice.nodo.get(clave)!;
    return TextUtil.normalize(`${n.codigo ?? ''} ${n.texto}`).includes(buscado);
  };
  // Con texto: ¿este nodo se ve? (coincide, tiene un descendiente que coincide,
  // o lo contiene un componente que coincide).
  const verdes = new Map<string, boolean>();
  const seVe = (clave: string, contenedorCoincide: boolean): boolean => {
    const propio = coincide(clave);
    let alguno = false;
    for (const h of indice.hijos.get(clave) ?? []) {
      if (seVe(h, contenedorCoincide || propio)) alguno = true;
    }
    const visible = contenedorCoincide || propio || alguno;
    verdes.set(clave, visible);
    return visible;
  };
  if (buscado) for (const r of indice.raices) seVe(r, false);

  const recorrer = (clave: string): boolean => {
    if (buscado && !verdes.get(clave)) return true;
    if (filas.length === tope) {
      hayMas = true;
      return false;
    }
    const hijos = indice.hijos.get(clave) ?? [];
    const abierto = buscado
      ? hijos.length > 0 && !cerrados.has(clave)
      : abiertos.has(clave);
    filas.push({
      nodo: indice.nodo.get(clave)!,
      clave,
      profundidad: indice.profundidad.get(clave)!,
      tieneHijos: hijos.length > 0,
      abierto,
      ruta: indice.ruta.get(clave)!,
    });
    if (abierto) {
      for (const h of hijos) if (!recorrer(h)) return false;
    }
    return true;
  };
  for (const r of indice.raices) if (!recorrer(r)) break;
  return { filas, hayMas };
}

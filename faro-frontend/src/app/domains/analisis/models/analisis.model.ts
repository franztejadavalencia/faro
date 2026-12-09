import { CriterioProrrateo } from '../../negocio/models/negocio.model';

/** Espejo de `analisis/dto/analisis.dto.ts` (D14). Los montos son texto con su escala. */

/** `CERRADO`: su foto; `PRELIMINAR`: calculado en vivo (decisión 220). */
export type EstadoAnalisis = 'CERRADO' | 'PRELIMINAR';
export type ResultadoDeUtilidad = 'GANA' | 'PIERDE' | 'NEUTRO';

/**
 * Los valores de un producto, una línea o el negocio en el mes (spec §5.3 a §5.5). Lo que revela el costo **no llega**
 * sin `ver_costos` del módulo (decisión 222); `resultado` sí.
 */
export interface ValoresResultado {
  unidades: string;
  ventaNeta: string;
  costoVenta?: string;
  perdidaInventario?: string;
  margenContribucion?: string;
  /** MC / VN en %; `null` sin ventas. */
  mcPorcentaje?: string | null;
  gastoAsignado: string;
  utilidadNeta?: string;
  resultado: ResultadoDeUtilidad;
}

export interface ProductoResultado extends ValoresResultado {
  idProducto: number;
  codigo: string;
  nombre: string;
  /** La línea al cerrar (mes cerrado) o la actual (preliminar). */
  idLinea: number;
  linea: string;
}

export interface LineaResultado extends ValoresResultado {
  idLinea: number;
  nombre: string;
  cantidadProductos: number;
}

export interface TotalesResultado extends ValoresResultado {
  /** G: Σ de los gastos de operación del mes. */
  gastoTotal: string;
  gastoSinAsignar: string;
  /** Σ UN − G sin asignar: lo que se compara con el resultado contable. */
  resultadoNegocio?: string;
}

export interface EstadoResultados {
  /** `AAAA-MM`. */
  mes: string;
  estado: EstadoAnalisis;
  criterio: CriterioProrrateo;
  /** Textos sin montos (decisión 223); solo en la vista preliminar. */
  avisos: string[];
  productos: ProductoResultado[];
  lineas: LineaResultado[];
  totales: TotalesResultado;
}

export interface PosicionRanking {
  posicion: number;
  ventaNeta: string;
  margenContribucion?: string;
  gastoAsignado: string;
  utilidadNeta?: string;
}

export interface RankingProducto extends PosicionRanking {
  idProducto: number;
  codigo: string;
  nombre: string;
  linea: string;
}

export interface RankingLinea extends PosicionRanking {
  idLinea: number;
  nombre: string;
}

export interface Ranking {
  mes: string;
  estado: EstadoAnalisis;
  avisos: string[];
  limite: number;
  productos: { gana: RankingProducto[]; pierde: RankingProducto[] };
  lineas: { gana: RankingLinea[]; pierde: RankingLinea[] };
}

/** Cambio contra el mes anterior (D15, decisión 228): `porcentaje` va sobre el valor absoluto del anterior. */
export interface Variacion {
  absoluta: string;
  /** `null` si el mes anterior vale 0. */
  porcentaje: string | null;
}

export interface VariacionDelMes {
  ventaNeta: Variacion;
  margenContribucion?: Variacion;
  resultadoNegocio?: Variacion;
}

export interface RegimenDelMes {
  codigo: 'GENERAL' | 'SIMPLIFICADO';
  nombre: string;
}

/** Los totales del negocio en un mes de la serie. Lo que revela el costo no llega sin `ver_costos`. */
export interface MesDelDashboard {
  mes: string;
  estado: EstadoAnalisis;
  avisos: string[];
  regimen: RegimenDelMes | null;
  /** Solo el mes en que **empieza** un régimen nuevo (decisión 226). */
  cambioDeRegimen: boolean;
  unidades: string;
  ventaNeta: string;
  costoVenta?: string;
  margenContribucion?: string;
  mcPorcentaje?: string | null;
  gastoTotal: string;
  gastoSinAsignar: string;
  utilidadNeta?: string;
  resultadoNegocio?: string;
  /** `null` solo en el mes de `fecha_inicio`. */
  variacion: VariacionDelMes | null;
}

export interface Dashboard {
  desde: string;
  hasta: string;
  /** Del más antiguo al más reciente, sin huecos. */
  meses: MesDelDashboard[];
}

/** Espejo de `contabilidad/dto/libro.dto.ts` y `cuadre.dto.ts` (D12). Los montos son texto con su escala. */

export type TipoCuenta =
  'ACTIVO' | 'PASIVO' | 'PATRIMONIO' | 'INGRESO' | 'COSTO' | 'GASTO';
export type NaturalezaCuenta = 'DEUDORA' | 'ACREEDORA';
export type TipoAsiento = 'AUTOMATICO' | 'REVERSION' | 'MANUAL';
export type TipoDocumentoContable =
  'COMPRA' | 'VENTA' | 'GASTO' | 'AJUSTE_INVENTARIO';

export interface CuentaDelPlan {
  idCuenta: number;
  codigo: string;
  nombre: string;
  tipo: TipoCuenta;
  naturaleza: NaturalezaCuenta;
  usaAuxiliarProducto: boolean;
  idCuentaPadre: number | null;
  /** Tiene subcuentas (la `5.2.1`): no recibe movimientos. */
  esAgrupadora: boolean;
}

export interface ReferenciaCuenta {
  idCuenta: number;
  codigo: string;
  nombre: string;
}

export interface ProductoDelAsiento {
  idProducto: number;
  codigo: string;
  nombre: string;
}

/** El documento del asiento (`null` en uno manual). */
export interface DocumentoDelAsiento {
  tipo: TipoDocumentoContable;
  id: number;
  numero: number;
}

export interface LineaDelDiario {
  cuenta: ReferenciaCuenta;
  producto: ProductoDelAsiento | null;
  debe: string;
  haber: string;
}

export interface AsientoDelDiario {
  idAsiento: number;
  numero: number;
  fecha: string;
  glosa: string;
  tipo: TipoAsiento;
  documento: DocumentoDelAsiento | null;
  asientoRevertido: { idAsiento: number; numero: number } | null;
  lineas: LineaDelDiario[];
}

export interface Diario {
  mes: string;
  items: AsientoDelDiario[];
  total: number;
  pagina: number;
  tamano: number;
  resumen: { cantidadAsientos: number; totalDebe: string; totalHaber: string };
}

export interface FiltroDiario {
  /** `AAAA-MM`; por defecto el mes en curso. */
  mes?: string;
  tipo?: TipoAsiento;
  pagina?: number;
  tamano?: number;
}

export interface MovimientoDelMayor {
  idAsientoDetalle: number;
  idAsiento: number;
  numero: number;
  fecha: string;
  glosa: string;
  documento: DocumentoDelAsiento | null;
  producto: ProductoDelAsiento | null;
  debe: string;
  haber: string;
  /** Acumulado en el sentido de la naturaleza de la cuenta (decisión 214). */
  saldo: string;
}

export interface Mayor {
  cuenta: CuentaDelPlan;
  producto: ProductoDelAsiento | null;
  desde: string;
  hasta: string;
  /** El saldo antes de `desde`: desde siempre o desde el 1 de enero en las cuentas de resultados. */
  saldoAnterior: string;
  items: MovimientoDelMayor[];
  total: number;
  pagina: number;
  tamano: number;
  totales: { debe: string; haber: string; saldoFinal: string };
}

export interface FiltroMayor {
  idCuenta: number;
  /** Solo en una cuenta con auxiliar por producto. */
  idProducto?: number;
  desde?: string;
  hasta?: string;
  pagina?: number;
  tamano?: number;
}

export interface ResultadoDeProducto {
  producto: ProductoDelAsiento;
  ventas: string;
  it: string;
  ventaNeta: string;
  costoVenta: string;
  perdidas: string;
  sobrantes: string;
  perdidaInventario: string;
  margenContribucion: string;
}

export interface DiferenciaDeInventario {
  producto: ProductoDelAsiento | null;
  contable: string;
  kardex: string;
  diferencia: string;
}

export interface Cuadre {
  mes: string;
  desde: string;
  hasta: string;
  /** Las tres igualdades se cumplen: el cierre (D13) lo exige. */
  cuadra: boolean;
  igualdades: {
    /** Σ Inventario[i] = cuenta Inventario = stock valorado del kardex, al fin del mes. */
    inventario: {
      auxiliares: string;
      cuenta: string;
      kardex: string;
      diferencias: DiferenciaDeInventario[];
      cuadra: boolean;
    };
    /** Σ Ventas[i] = cuenta Ventas, del mes. */
    ventas: { auxiliares: string; cuenta: string; cuadra: boolean };
    /** Σ UN_i = resultado contable del mes (decisión 213). */
    resultado: {
      utilidadProductos: string;
      resultadoContable: string;
      cuadra: boolean;
    };
  };
  porProducto: ResultadoDeProducto[];
  /** G: Σ de las subcuentas de gastos de operación. */
  gastos: string;
  resultadoContable: string;
}

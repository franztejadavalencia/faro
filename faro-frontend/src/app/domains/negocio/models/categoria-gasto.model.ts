/** Espejo de `gastos/dto/categoria-gasto.dto.ts` (decisión 162). */
export interface CuentaCategoria {
  idCuenta: number;
  /** Subcuenta `5.2.1.NN`. */
  codigo: string;
  nombre: string;
}

export interface CategoriaGasto {
  idCategoriaGasto: number;
  nombre: string;
  activa: boolean;
  cuenta: CuentaCategoria;
}

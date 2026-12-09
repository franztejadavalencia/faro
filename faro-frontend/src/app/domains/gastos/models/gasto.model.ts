import { MedioPago } from '@shared/utils/medio-pago.util';
import { CodigoRegimen } from '../../negocio/models/regimen.model';

/** Espejo de `gastos/dto/gasto.dto.ts` (D11). Los montos son texto con su escala. */

export interface Gasto {
  idGasto: number;
  numero: number;
  fecha: string;
  categoria: { idCategoriaGasto: number; nombre: string };
  descripcion: string;
  regimen: { idRegimen: number; codigo: CodigoRegimen; nombre: string };
  conFactura: boolean;
  numeroFactura: string | null;
  medioPago: MedioPago;
  /** Lo pagado, con impuestos. */
  bruto: string;
  iva: string;
  /** Lo que va a la cuenta de la categoría. */
  neto: string;
  /** Se puede copiar al mes siguiente. */
  esRecurrente: boolean;
  /** El gasto del que se copió. */
  idGastoOrigen: number | null;
  anulado: boolean;
  motivoAnulacion: string | null;
  usuarioAnulacion: { idUsuario: number; nombre: string } | null;
}

/** Totales de **todo** el filtro, sin los anulados (aunque se muestren). */
export interface ResumenGastos {
  cantidad: number;
  totalBruto: string;
  totalIva: string;
  totalNeto: string;
}

export interface PaginaGastos {
  items: Gasto[];
  total: number;
  pagina: number;
  tamano: number;
  resumen: ResumenGastos;
}

export interface FiltroGastos {
  /** `AAAA-MM-DD`; por defecto el primer día del mes en curso (La Paz). */
  desde?: string;
  /** `AAAA-MM-DD`; por defecto hoy (La Paz). */
  hasta?: string;
  idCategoriaGasto?: number;
  conFactura?: boolean;
  soloRecurrentes?: boolean;
  /** Por defecto solo los no anulados. */
  incluirAnulados?: boolean;
  pagina?: number;
  tamano?: number;
}

export interface CrearGasto {
  fecha: string;
  idCategoriaGasto: number;
  descripcion: string;
  /** Lo pagado, con impuestos: mayor que 0, hasta 2 decimales. */
  monto: string;
  conFactura: boolean;
  /** Solo con factura. */
  numeroFactura?: string;
  medioPago: MedioPago;
  esRecurrente: boolean;
  /** UUID del formulario: un reenvío con la misma clave devuelve el gasto guardado (decisión 212). */
  claveEnvio: string;
}

/** `repetida` si el backend respondió 200: el gasto ya estaba guardado con esa clave. */
export interface ResultadoGasto {
  gasto: Gasto;
  repetida: boolean;
}

/** Un recurrente del mes anterior, con su copia vigente si ya se copió (decisión 210). */
export interface GastoRecurrente extends Gasto {
  yaCopiado: boolean;
  copia: {
    idGasto: number;
    numero: number;
    fecha: string;
    bruto: string;
  } | null;
}

/** Un gasto elegido para copiar; sin `monto`, el del origen. */
export interface GastoACopiar {
  idGastoOrigen: number;
  monto?: string;
  /** La factura del mes: la del origen no se copia. */
  numeroFactura?: string;
  /** Por defecto `true`: la cadena sigue al mes siguiente. */
  esRecurrente?: boolean;
}

/** Copia con **una sola fecha** (decisión 211); el origen es el mes anterior al de esa fecha. */
export interface CopiarRecurrentes {
  fecha: string;
  gastos: GastoACopiar[];
}

export interface ResultadoCopia {
  /** Las copias nuevas. */
  copiados: Gasto[];
  /** Las copias que ya existían: no se duplicaron. */
  yaCopiados: Gasto[];
}

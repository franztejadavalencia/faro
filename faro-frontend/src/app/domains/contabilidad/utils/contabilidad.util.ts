import { MODULOS } from '@shared/constants/modulos';
import {
  CuentaDelPlan,
  DocumentoDelAsiento,
  NaturalezaCuenta,
  TipoAsiento,
  TipoCuenta,
  TipoDocumentoContable,
} from '../models/contabilidad.model';

const TIPOS_CUENTA: Record<TipoCuenta, string> = {
  ACTIVO: 'Activo',
  PASIVO: 'Pasivo',
  PATRIMONIO: 'Patrimonio',
  INGRESO: 'Ingreso',
  COSTO: 'Costo',
  GASTO: 'Gasto',
};

export const TIPOS_ASIENTO: readonly { codigo: TipoAsiento; nombre: string }[] =
  [
    { codigo: 'AUTOMATICO', nombre: 'Automático' },
    { codigo: 'REVERSION', nombre: 'Reversión' },
    { codigo: 'MANUAL', nombre: 'Manual' },
  ];

export const nombreDeTipoCuenta = (tipo: TipoCuenta): string =>
  TIPOS_CUENTA[tipo] ?? tipo;

export const nombreDeNaturaleza = (n: NaturalezaCuenta): string =>
  n === 'DEUDORA' ? 'Deudora' : 'Acreedora';

export const nombreDeTipoAsiento = (tipo: TipoAsiento): string =>
  TIPOS_ASIENTO.find((t) => t.codigo === tipo)?.nombre ?? tipo;

/** El nivel de cada cuenta (0 la raíz), siguiendo `idCuentaPadre`: da la sangría del plan. */
export function nivelesDelPlan(
  cuentas: readonly CuentaDelPlan[],
): Map<number, number> {
  const porId = new Map(cuentas.map((c) => [c.idCuenta, c]));
  const niveles = new Map<number, number>();
  const nivelDe = (c: CuentaDelPlan): number => {
    const conocido = niveles.get(c.idCuenta);
    if (conocido !== undefined) return conocido;
    const padre = c.idCuentaPadre === null ? null : porId.get(c.idCuentaPadre);
    const nivel = padre ? nivelDe(padre) + 1 : 0;
    niveles.set(c.idCuenta, nivel);
    return nivel;
  };
  for (const c of cuentas) nivelDe(c);
  return niveles;
}

/** Las cuentas que contienen el texto en su código o su nombre (sin distinguir mayúsculas ni tildes). */
export function filtrarCuentas(
  cuentas: readonly CuentaDelPlan[],
  texto: string,
): CuentaDelPlan[] {
  const q = normalizar(texto);
  if (!q) return [...cuentas];
  return cuentas.filter(
    (c) => normalizar(c.codigo).includes(q) || normalizar(c.nombre).includes(q),
  );
}

const normalizar = (texto: string): string =>
  texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const NOMBRES_DOCUMENTO: Record<TipoDocumentoContable, string> = {
  COMPRA: 'Compra',
  VENTA: 'Venta',
  GASTO: 'Gasto',
  AJUSTE_INVENTARIO: 'Ajuste',
};

/** «Compra 12», «Venta 40», «Gasto 7» o «Ajuste 3». */
export const etiquetaDeDocumentoContable = (d: DocumentoDelAsiento): string =>
  `${NOMBRES_DOCUMENTO[d.tipo]} ${d.numero}`;

/** La ruta del documento que originó el asiento. */
export function rutaDeDocumentoContable(d: DocumentoDelAsiento): string[] {
  switch (d.tipo) {
    case 'COMPRA':
      return ['/compras', String(d.id)];
    case 'VENTA':
      return ['/ventas', String(d.id)];
    case 'GASTO':
      return ['/gastos', String(d.id)];
    case 'AJUSTE_INVENTARIO':
      return ['/ajustes-inventario', String(d.id)];
  }
}

/** El módulo que hay que poder ver para abrir el documento (si no, se muestra como texto). */
export function moduloDeDocumentoContable(tipo: TipoDocumentoContable): string {
  switch (tipo) {
    case 'COMPRA':
      return MODULOS.COMPRAS;
    case 'VENTA':
      return MODULOS.VENTAS;
    case 'GASTO':
      return MODULOS.GASTOS;
    case 'AJUSTE_INVENTARIO':
      return MODULOS.AJUSTES_INVENTARIO;
  }
}

/** La clase de color de un monto con signo: ganancia en púrpura, pérdida en naranja, cero sin color (sin aritmética). */
export function claseDeSigno(valor: string): string {
  if (/^-/.test(valor)) return 'perdida';
  return /^[+]?0+(\.0+)?$/.test(valor) ? '' : 'ganancia';
}

/** El número de la última página de `total` elementos en páginas de `tamano` (al menos la 1). */
export function ultimaPagina(total: number, tamano: number): number {
  return Math.max(1, Math.ceil(total / tamano));
}

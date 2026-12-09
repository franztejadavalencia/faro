import { CuentaDelPlan } from '../models/contabilidad.model';
import {
  claseDeSigno,
  etiquetaDeDocumentoContable,
  filtrarCuentas,
  moduloDeDocumentoContable,
  nivelesDelPlan,
  nombreDeNaturaleza,
  nombreDeTipoAsiento,
  nombreDeTipoCuenta,
  rutaDeDocumentoContable,
  ultimaPagina,
} from './contabilidad.util';

const cuenta = (
  idCuenta: number,
  codigo: string,
  nombre: string,
  idCuentaPadre: number | null = null,
): CuentaDelPlan => ({
  idCuenta,
  codigo,
  nombre,
  tipo: 'ACTIVO',
  naturaleza: 'DEUDORA',
  usaAuxiliarProducto: false,
  idCuentaPadre,
  esAgrupadora: false,
});

describe('contabilidad.util', () => {
  it('nombra el tipo y la naturaleza de la cuenta y el tipo de asiento', () => {
    expect(nombreDeTipoCuenta('PATRIMONIO')).toBe('Patrimonio');
    expect(nombreDeTipoCuenta('GASTO')).toBe('Gasto');
    expect(nombreDeNaturaleza('DEUDORA')).toBe('Deudora');
    expect(nombreDeNaturaleza('ACREEDORA')).toBe('Acreedora');
    expect(nombreDeTipoAsiento('REVERSION')).toBe('Reversión');
    expect(nombreDeTipoAsiento('AUTOMATICO')).toBe('Automático');
  });

  it('el nivel sale de la cadena de padres, sin importar el orden de la lista', () => {
    const plan = [
      cuenta(3, '5.2.1.01', 'Alquileres', 2),
      cuenta(1, '5', 'Costos y gastos'),
      cuenta(2, '5.2.1', 'Gastos de operación', 1),
    ];
    const niveles = nivelesDelPlan(plan);
    expect(niveles.get(1)).toBe(0);
    expect(niveles.get(2)).toBe(1);
    expect(niveles.get(3)).toBe(2);
  });

  it('un padre que no está en la lista deja la cuenta como raíz', () => {
    expect(nivelesDelPlan([cuenta(9, '9', 'Huérfana', 99)]).get(9)).toBe(0);
  });

  it('filtra por código o nombre sin distinguir mayúsculas ni tildes', () => {
    const plan = [
      cuenta(1, '1.1.1.01', 'Caja'),
      cuenta(2, '1.1.4.01', 'Inventario de mercaderías'),
      cuenta(3, '4.1.1.01', 'Ventas de mercaderías'),
    ];
    expect(filtrarCuentas(plan, 'MERCADERIAS').map((c) => c.idCuenta)).toEqual([
      2, 3,
    ]);
    expect(filtrarCuentas(plan, '1.1.1').map((c) => c.idCuenta)).toEqual([1]);
    expect(filtrarCuentas(plan, '  ').length).toBe(3);
    expect(filtrarCuentas(plan, 'xyz')).toEqual([]);
  });

  it('el documento se nombra y se enlaza según su tipo, y pide el módulo correspondiente', () => {
    const doc = (tipo: 'COMPRA' | 'VENTA' | 'GASTO' | 'AJUSTE_INVENTARIO') => ({
      tipo,
      id: 9,
      numero: 3,
    });
    expect(etiquetaDeDocumentoContable(doc('COMPRA'))).toBe('Compra 3');
    expect(etiquetaDeDocumentoContable(doc('AJUSTE_INVENTARIO'))).toBe(
      'Ajuste 3',
    );
    expect(rutaDeDocumentoContable(doc('COMPRA'))).toEqual(['/compras', '9']);
    expect(rutaDeDocumentoContable(doc('VENTA'))).toEqual(['/ventas', '9']);
    expect(rutaDeDocumentoContable(doc('GASTO'))).toEqual(['/gastos', '9']);
    expect(rutaDeDocumentoContable(doc('AJUSTE_INVENTARIO'))).toEqual([
      '/ajustes-inventario',
      '9',
    ]);
    expect(moduloDeDocumentoContable('COMPRA')).toBe('compras');
    expect(moduloDeDocumentoContable('VENTA')).toBe('ventas');
    expect(moduloDeDocumentoContable('GASTO')).toBe('gastos');
    expect(moduloDeDocumentoContable('AJUSTE_INVENTARIO')).toBe(
      'ajustes_inventario',
    );
  });

  it('el color sale del signo del texto, sin aritmética', () => {
    expect(claseDeSigno('-12.50')).toBe('perdida');
    expect(claseDeSigno('12.50')).toBe('ganancia');
    expect(claseDeSigno('+12.50')).toBe('ganancia');
    expect(claseDeSigno('0.00')).toBe('');
    expect(claseDeSigno('0')).toBe('');
  });

  it('la última página sale del total y el tamaño; nunca menos de la 1', () => {
    expect(ultimaPagina(0, 50)).toBe(1);
    expect(ultimaPagina(50, 50)).toBe(1);
    expect(ultimaPagina(51, 50)).toBe(2);
    expect(ultimaPagina(230, 50)).toBe(5);
  });
});

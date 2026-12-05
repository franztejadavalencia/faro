import {
  CATEGORIAS_GASTO_INICIALES,
  CODIGOS_SISTEMA,
  naturalezaDe,
  PLAN_DE_CUENTAS_INICIAL,
} from './plan-cuentas.constants';

/** Spec §5.8: cada fila de la tabla del plan de cuentas semilla. */
const SPEC_5_8: [string, string, string, boolean][] = [
  ['1.1.1.01', 'CAJA', 'ACTIVO', false],
  ['1.1.1.02', 'BANCOS', 'ACTIVO', false],
  ['1.1.3.01', 'CREDITO_FISCAL_IVA', 'ACTIVO', false],
  ['1.1.4.01', 'INVENTARIO', 'ACTIVO', true],
  ['2.1.3.01', 'DEBITO_FISCAL_IVA', 'PASIVO', false],
  ['2.1.3.02', 'IT_POR_PAGAR', 'PASIVO', false],
  ['3.1.1.01', 'CAPITAL', 'PATRIMONIO', false],
  ['4.1.1.01', 'VENTAS', 'INGRESO', true],
  ['4.2.1.01', 'SOBRANTES', 'INGRESO', true],
  ['5.1.1.01', 'COSTO_VENTAS', 'COSTO', true],
  ['5.1.2.01', 'PERDIDAS_INVENTARIO', 'COSTO', true],
  ['5.2.2.01', 'IT_GASTO', 'GASTO', true],
];

describe('PLAN_DE_CUENTAS_INICIAL', () => {
  it.each(SPEC_5_8)(
    '%s es %s (%s, auxiliar de producto: %s)',
    (codigo, codigoSistema, tipo, aux) => {
      const cuenta = PLAN_DE_CUENTAS_INICIAL.find((c) => c.codigo === codigo);
      expect(cuenta).toBeDefined();
      expect(cuenta!.codigoSistema).toBe(codigoSistema);
      expect(cuenta!.tipo).toBe(tipo);
      expect(cuenta!.usaAuxiliarProducto).toBe(aux);
    },
  );

  it('trae las doce de la tabla más la agrupadora 5.2.1, sin auxiliar', () => {
    expect(PLAN_DE_CUENTAS_INICIAL).toHaveLength(SPEC_5_8.length + 1);
    const agrupadora = PLAN_DE_CUENTAS_INICIAL.find(
      (c) => c.codigoSistema === CODIGOS_SISTEMA.GASTOS_OPERACION,
    );
    expect(agrupadora).toMatchObject({
      codigo: '5.2.1',
      tipo: 'GASTO',
      usaAuxiliarProducto: false,
    });
  });

  it('los códigos y los codigo_sistema no se repiten', () => {
    const codigos = PLAN_DE_CUENTAS_INICIAL.map((c) => c.codigo);
    const sistema = PLAN_DE_CUENTAS_INICIAL.map((c) => c.codigoSistema);
    expect(new Set(codigos).size).toBe(codigos.length);
    expect(new Set(sistema).size).toBe(sistema.length);
  });

  it('cada codigo_sistema de CODIGOS_SISTEMA está en el plan', () => {
    const sistema = new Set(
      PLAN_DE_CUENTAS_INICIAL.map((c) => c.codigoSistema),
    );
    for (const codigo of Object.values(CODIGOS_SISTEMA)) {
      expect(sistema.has(codigo)).toBe(true);
    }
  });

  it('el primer dígito del código es el del tipo (1 Activo … 5 Costos y gastos)', () => {
    const por: Record<string, string> = {
      '1': 'ACTIVO',
      '2': 'PASIVO',
      '3': 'PATRIMONIO',
      '4': 'INGRESO',
    };
    for (const c of PLAN_DE_CUENTAS_INICIAL) {
      const primero = c.codigo[0];
      if (primero === '5') expect(['COSTO', 'GASTO']).toContain(c.tipo);
      else expect(c.tipo).toBe(por[primero]);
    }
  });
});

describe('naturalezaDe', () => {
  it.each([
    ['ACTIVO', 'DEUDORA'],
    ['COSTO', 'DEUDORA'],
    ['GASTO', 'DEUDORA'],
    ['PASIVO', 'ACREEDORA'],
    ['PATRIMONIO', 'ACREEDORA'],
    ['INGRESO', 'ACREEDORA'],
  ] as const)('%s es %s', (tipo, naturaleza) => {
    expect(naturalezaDe(tipo)).toBe(naturaleza);
  });
});

describe('CATEGORIAS_GASTO_INICIALES', () => {
  it('son las cinco de spec §5.8, en orden', () => {
    expect([...CATEGORIAS_GASTO_INICIALES]).toEqual([
      'Alquileres',
      'Sueldos',
      'Servicios básicos',
      'Impuesto régimen simplificado',
      'Otros',
    ]);
  });
});

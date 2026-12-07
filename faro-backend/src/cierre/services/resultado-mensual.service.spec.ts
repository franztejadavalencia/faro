import { BadRequestException } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { EntityManager } from 'typeorm';
import { CuadreService } from '@contabilidad/services/cuadre.service';
import { ResultadoMensualService } from './resultado-mensual.service';

const d = (v: string) => new Decimal(v);

/** El cuadre del mes con un producto vendido (VN 100, CV 40) y G 30. */
const cuadre = {
  mes: '2026-11',
  desde: '2026-11-01',
  hasta: '2026-11-30',
  gastos: d('30'),
  porProducto: [
    {
      idProducto: 7,
      ventaNeta: d('100'),
      costoVenta: d('40'),
      perdidaInventario: d('0'),
      margenContribucion: d('60'),
    },
  ],
  cuadra: true,
};

/** Un `manager` que responde por el texto de cada consulta; `porcentajes` son los vigentes. */
const managerCon = (porcentajes: { id_linea: number; porcentaje: string }[]) =>
  ({
    query: jest.fn((sql: string) => {
      if (sql.includes('FROM venta_detalle')) {
        return Promise.resolve([{ id_producto: 7, unidades: '2' }]);
      }
      if (sql.includes('criterio_prorrateo FROM negocio')) {
        return Promise.resolve([{ criterio_prorrateo: 'MANUAL_LINEA' }]);
      }
      if (sql.includes('FROM prorrateo_linea')) {
        return Promise.resolve(porcentajes);
      }
      return Promise.resolve([{ id_producto: 7, id_linea: 1 }]);
    }),
  }) as unknown as EntityManager;

const servicio = () =>
  new ResultadoMensualService({
    delMes: jest.fn().mockResolvedValue(cuadre),
  } as unknown as CuadreService);

describe('ResultadoMensualService.calcular con MANUAL_LINEA incompleto', () => {
  const incompleto = [{ id_linea: 1, porcentaje: '60' }];

  it('el cierre rechaza (decisión 143)', async () => {
    await expect(
      servicio().calcular(1, '2026-11', managerCon(incompleto)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('la vista preliminar no lanza: todo G queda sin asignar y lo informa', async () => {
    const r = await servicio().calcular(1, '2026-11', managerCon(incompleto), {
      tolerarProrrateoIncompleto: true,
    });
    expect(r.prorrateoIncompleto).toContain('no está completo');
    expect(r.gastoSinAsignar.toFixed(2)).toBe('30.00');
    expect(r.productos[0].gastoAsignado.toFixed(2)).toBe('0.00');
    expect(r.productos[0].utilidadNeta.toFixed(2)).toBe('60.00');
  });

  it('con los porcentajes completos reparte igual en los dos caminos', async () => {
    const completo = [{ id_linea: 1, porcentaje: '100' }];
    for (const opciones of [undefined, { tolerarProrrateoIncompleto: true }]) {
      const r = await servicio().calcular(
        1,
        '2026-11',
        managerCon(completo),
        opciones,
      );
      expect(r.prorrateoIncompleto).toBeNull();
      expect(r.gastoSinAsignar.toFixed(2)).toBe('0.00');
      expect(r.productos[0].gastoAsignado.toFixed(2)).toBe('30.00');
    }
  });
});

import { MesDelDashboard } from '../models/analisis.model';
import {
  cambiosDeRegimen,
  conTransparencia,
  etiquetaCorta,
  hayDatos,
  pluginMarcaDeRegimen,
  valoresDeGrafico,
  variacionLegible,
} from './dashboard.util';

const mes = (
  m: string,
  extra: Partial<MesDelDashboard> = {},
): MesDelDashboard => ({
  mes: m,
  estado: 'CERRADO',
  avisos: [],
  regimen: { codigo: 'SIMPLIFICADO', nombre: 'Simplificado' },
  cambioDeRegimen: false,
  unidades: '1.000',
  ventaNeta: '1000.50',
  margenContribucion: '400.00',
  gastoTotal: '300.00',
  gastoSinAsignar: '0.00',
  resultadoNegocio: '-20.00',
  variacion: null,
  ...extra,
});

describe('dashboard.util', () => {
  it('etiqueta corta del mes', () => {
    expect(etiquetaCorta('2026-09')).toBe('sep 2026');
    expect(etiquetaCorta('2026-01')).toBe('ene 2026');
  });

  describe('variacionLegible', () => {
    it('sube: signo +, ícono y clase ganancia', () => {
      expect(
        variacionLegible({ absoluta: '120.00', porcentaje: '12.50' }),
      ).toEqual({
        texto: 'Sube',
        icono: 'trending_up',
        porcentaje: '+12,50 %',
        clase: 'ganancia',
      });
    });

    it('baja: signo − y pérdida', () => {
      const v = variacionLegible({ absoluta: '-50.00', porcentaje: '-16.00' });
      expect(v.texto).toBe('Baja');
      expect(v.porcentaje).toBe('−16,00 %');
      expect(v.clase).toBe('perdida');
    });

    it('de −100 a 50 el % es positivo y es una mejora (decisión 228)', () => {
      const v = variacionLegible({ absoluta: '150.00', porcentaje: '150.00' });
      expect(v.texto).toBe('Sube');
      expect(v.porcentaje).toBe('+150,00 %');
    });

    it('igual: sin signo ni color', () => {
      const v = variacionLegible({ absoluta: '0.00', porcentaje: '0.00' });
      expect(v).toEqual({
        texto: 'Igual',
        icono: 'trending_flat',
        porcentaje: '0,00 %',
        clase: '',
      });
    });

    it('sin % (el mes anterior valía 0) devuelve null', () => {
      expect(
        variacionLegible({ absoluta: '30.00', porcentaje: null }).porcentaje,
      ).toBeNull();
    });
  });

  it('los valores de gráfico son number solo para dibujar; sin el campo, null', () => {
    const meses = [
      mes('2026-08'),
      mes('2026-09', { margenContribucion: undefined }),
    ];
    expect(valoresDeGrafico(meses, 'ventaNeta')).toEqual([1000.5, 1000.5]);
    expect(valoresDeGrafico(meses, 'margenContribucion')).toEqual([400, null]);
    expect(hayDatos(meses, 'ventaNeta')).toBeTrue();
    expect(hayDatos(meses, 'margenContribucion')).toBeFalse();
    expect(hayDatos([], 'ventaNeta')).toBeFalse();
  });

  it('los cambios de régimen salen con su posición y el nombre del régimen', () => {
    const meses = [
      mes('2026-08'),
      mes('2026-09', {
        cambioDeRegimen: true,
        regimen: { codigo: 'GENERAL', nombre: 'General' },
      }),
    ];
    expect(cambiosDeRegimen(meses)).toEqual([
      { indice: 1, etiqueta: 'Régimen General' },
    ]);
    expect(cambiosDeRegimen([mes('2026-08')])).toEqual([]);
  });

  it('no repite «Régimen» si el nombre del catálogo ya lo trae', () => {
    const cambio = mes('2026-09', {
      cambioDeRegimen: true,
      regimen: { codigo: 'GENERAL', nombre: 'Régimen General' },
    });
    expect(cambiosDeRegimen([cambio])[0].etiqueta).toBe('Régimen General');
  });

  it('el plugin de la marca no se crea si ningún mes cambia, y dibuja la línea si hay cambio', () => {
    expect(pluginMarcaDeRegimen([], '#000000')).toBeNull();
    const plugin = pluginMarcaDeRegimen(
      [{ indice: 1, etiqueta: 'Régimen General' }],
      '#2fc4b2',
    )!;
    expect(plugin.id).toBe('marcaDeRegimen');
    const ctx = jasmine.createSpyObj('ctx', [
      'save',
      'restore',
      'beginPath',
      'moveTo',
      'lineTo',
      'stroke',
      'setLineDash',
      'fillText',
      'measureText',
    ]);
    ctx.measureText.and.returnValue({ width: 100 });
    const getPixelForValue = jasmine.createSpy().and.returnValue(120);
    const dibujar = (right: number) =>
      (plugin.afterDatasetsDraw as (c: unknown) => void)({
        ctx,
        chartArea: { top: 10, bottom: 200, right },
        scales: { x: { getPixelForValue } },
      });
    dibujar(400);
    expect(getPixelForValue).toHaveBeenCalledWith(1);
    expect(ctx.moveTo).toHaveBeenCalledWith(120, 10);
    expect(ctx.lineTo).toHaveBeenCalledWith(120, 200);
    expect(ctx.fillText).toHaveBeenCalledWith('Régimen General', 124, 22);
    expect(ctx.textAlign).toBe('left');
    // Sin sitio a la derecha, la etiqueta va a la izquierda de la línea.
    dibujar(150);
    expect(ctx.fillText).toHaveBeenCalledWith('Régimen General', 116, 22);
    expect(ctx.textAlign).toBe('right');
  });

  it('transparencia solo a un #rrggbb', () => {
    expect(conTransparencia(' #0b2f66 ')).toBe('#0b2f6655');
    expect(conTransparencia('rgb(1,2,3)')).toBe('rgb(1,2,3)');
  });
});

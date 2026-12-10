import type { Plugin } from 'chart.js';

import { MesDelDashboard, Variacion } from '../models/analisis.model';

/** Cuántos meses ofrece el selector; 7 (seis cerrados y el actual) es el de la defensa. */
export const OPCIONES_MESES = [3, 7, 12] as const;
export const MESES_POR_DEFECTO = 7;

const CORTOS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

/** `"2026-09"` → `"sep 2026"`. */
export function etiquetaCorta(mes: string): string {
  const [anio, m] = mes.split('-');
  return `${CORTOS[Number(m) - 1] ?? m} ${anio}`;
}

export interface VariacionLegible {
  texto: 'Sube' | 'Baja' | 'Igual';
  icono: string;
  /** El monto con signo se muestra con `moneda`; aquí solo el % ya con su signo, o `null`. */
  porcentaje: string | null;
  /** `ganancia` si mejora, `perdida` si empeora, vacío si igual. */
  clase: 'ganancia' | 'perdida' | '';
}

const ES_CERO = /^-?0+(\.0+)?$/;

/**
 * Cómo se lee una variación: el sentido sale del signo del texto (sin aritmética) y el % se muestra tal cual lo
 * calculó el backend (decisión 228), con coma y signo.
 */
export function variacionLegible(v: Variacion): VariacionLegible {
  const igual = ES_CERO.test(v.absoluta);
  const baja = !igual && v.absoluta.startsWith('-');
  const texto = igual ? 'Igual' : baja ? 'Baja' : 'Sube';
  let porcentaje: string | null = null;
  if (v.porcentaje !== null && /^-?\d+(\.\d+)?$/.test(v.porcentaje)) {
    const negativo = v.porcentaje.startsWith('-');
    const valor = v.porcentaje.replace('-', '').replace('.', ',');
    const cero = ES_CERO.test(v.porcentaje);
    porcentaje = `${cero ? '' : negativo ? '−' : '+'}${valor} %`;
  }
  return {
    texto,
    icono: igual ? 'trending_flat' : baja ? 'trending_down' : 'trending_up',
    porcentaje,
    clase: igual ? '' : baja ? 'perdida' : 'ganancia',
  };
}

type Serie = 'ventaNeta' | 'margenContribucion' | 'resultadoNegocio';

/**
 * Los valores de una serie como `number`, **solo para dibujar** (decisión 41): nunca para calcular ni mostrar.
 * Un mes sin el campo (sin `ver_costos`) queda en `null`.
 */
export function valoresDeGrafico(
  meses: readonly MesDelDashboard[],
  campo: Serie,
): (number | null)[] {
  return meses.map((m) => {
    const texto = m[campo];
    return texto === undefined ? null : Number(texto);
  });
}

/** ¿Llega esa serie (no la omitió el backend por falta de `ver_costos`)? */
export const hayDatos = (
  meses: readonly MesDelDashboard[],
  campo: Serie,
): boolean => meses.length > 0 && meses.every((m) => m[campo] !== undefined);

/** Los meses en que empieza un régimen nuevo: su posición en la serie y el nombre del régimen. */
export function cambiosDeRegimen(
  meses: readonly MesDelDashboard[],
): { indice: number; etiqueta: string }[] {
  const cambios: { indice: number; etiqueta: string }[] = [];
  meses.forEach((m, indice) => {
    if (m.cambioDeRegimen) {
      // El catálogo ya trae «Régimen General»: no se antepone dos veces (V13).
      const nombre = m.regimen?.nombre;
      cambios.push({
        indice,
        etiqueta: !nombre
          ? 'Cambio de régimen'
          : /^régimen /i.test(nombre)
            ? nombre
            : `Régimen ${nombre}`,
      });
    }
  });
  return cambios;
}

/** Un color `#rrggbb` con transparencia (`#rrggbbaa`); otro formato queda igual. */
export function conTransparencia(color: string, alfa = '55'): string {
  const c = color.trim();
  return /^#[0-9a-f]{6}$/i.test(c) ? `${c}${alfa}` : c;
}

/**
 * Plugin propio de chart.js (sin `chartjs-plugin-annotation`): una línea vertical punteada con su etiqueta en cada mes
 * en que cambia el régimen. Devuelve `null` si ningún mes cambia, para no registrar nada.
 */
export function pluginMarcaDeRegimen(
  cambios: readonly { indice: number; etiqueta: string }[],
  color: string,
): Plugin | null {
  if (cambios.length === 0) return null;
  return {
    id: 'marcaDeRegimen',
    afterDatasetsDraw(chart) {
      const { ctx, chartArea, scales } = chart;
      const x = scales['x'];
      if (!x) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.font = '12px Manrope, sans-serif';
      for (const c of cambios) {
        const px = x.getPixelForValue(c.indice);
        ctx.beginPath();
        ctx.moveTo(px, chartArea.top);
        ctx.lineTo(px, chartArea.bottom);
        ctx.stroke();
        ctx.setLineDash([]);
        // Si no cabe a la derecha de la línea (último mes), va a su izquierda.
        const cabe =
          px + 4 + ctx.measureText(c.etiqueta).width <= chartArea.right;
        ctx.textAlign = cabe ? 'left' : 'right';
        ctx.fillText(c.etiqueta, cabe ? px + 4 : px - 4, chartArea.top + 12);
        ctx.setLineDash([6, 4]);
      }
      ctx.restore();
    },
  };
}

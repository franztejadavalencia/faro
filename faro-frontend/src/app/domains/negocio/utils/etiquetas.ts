import { CriterioProrrateo, MetodoValuacion } from '../models/negocio.model';

/** Textos de pantalla del método de valuación (los mismos del registro). */
export const NOMBRE_VALUACION: Record<MetodoValuacion, string> = {
  PPP: 'Precio promedio ponderado (PPP)',
  PEPS: 'Primero en entrar, primero en salir (PEPS)',
};

export interface OpcionProrrateo {
  codigo: CriterioProrrateo;
  nombre: string;
  descripcion: string;
}

/** Los tres criterios de prorrateo de los gastos indirectos (spec §5.4). */
export const OPCIONES_PRORRATEO: readonly OpcionProrrateo[] = [
  {
    codigo: 'PORCENTAJE_VENTAS',
    nombre: 'Según las ventas',
    descripcion:
      'Cada producto recibe una parte de los gastos en proporción a lo que vendió en el mes.',
  },
  {
    codigo: 'UNIDADES',
    nombre: 'Según las unidades vendidas',
    descripcion:
      'Cada producto recibe una parte de los gastos en proporción a las unidades que vendió en el mes.',
  },
  {
    codigo: 'MANUAL_LINEA',
    nombre: 'Manual por línea',
    descripcion:
      'Usted asigna un porcentaje de los gastos a cada línea de productos (deben sumar 100) y dentro de la línea se reparte según las ventas.',
  },
];

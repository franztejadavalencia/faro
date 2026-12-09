import { Injectable } from '@angular/core';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartConfiguration,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
);

/** Lo único que la pantalla necesita de un gráfico dibujado. */
export interface GraficoVivo {
  destroy(): void;
}

/**
 * Dibuja un gráfico de chart.js en un `<canvas>`. Es el único punto que toca la librería: las pruebas lo sustituyen
 * por un doble (Karma no dibuja canvas de forma fiable). Solo se registra lo que se usa (barras, líneas, escalas,
 * tooltip y leyenda).
 */
@Injectable({ providedIn: 'root' })
export class GraficosService {
  crear(
    lienzo: HTMLCanvasElement,
    config: ChartConfiguration<'bar' | 'line'>,
  ): GraficoVivo {
    return new Chart(lienzo, config);
  }
}

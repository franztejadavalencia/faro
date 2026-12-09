import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { Dashboard, EstadoResultados, Ranking } from '../models/analisis.model';

/** Estado de resultados y ranking (D14): solo lectura. Sin `ver_costos` la API omite lo que revela el costo. */
@Injectable({ providedIn: 'root' })
export class AnalisisService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/analisis`;

  /**
   * El estado de resultados del mes `AAAA-MM` (por defecto el actual): la foto si está cerrado, la vista preliminar si
   * no. 400 si el mes es futuro o anterior al inicio del negocio.
   */
  estadoResultados(mes?: string): Observable<EstadoResultados> {
    return this.http.get<EstadoResultados>(`${this.url}/estado-resultados`, {
      params: mes ? new HttpParams().set('mes', mes) : undefined,
    });
  }

  /** Los que más ganan y los que más pierden del mes; `limite` de 1 a 50 (por defecto 5). */
  ranking(mes?: string, limite?: number): Observable<Ranking> {
    let params = new HttpParams();
    if (mes) params = params.set('mes', mes);
    if (limite !== undefined) params = params.set('limite', limite);
    return this.http.get<Ranking>(`${this.url}/ranking`, { params });
  }

  /**
   * Los últimos `meses` (1 a 12, por defecto 7) que terminan en `hasta` (`AAAA-MM`, por defecto el actual), con su
   * variación contra el mes anterior y la marca del cambio de régimen. 400 si `hasta` es futuro o anterior al inicio.
   */
  dashboard(hasta?: string, meses?: number): Observable<Dashboard> {
    let params = new HttpParams();
    if (hasta) params = params.set('hasta', hasta);
    if (meses !== undefined) params = params.set('meses', meses);
    return this.http.get<Dashboard>(`${this.url}/dashboard`, { params });
  }
}

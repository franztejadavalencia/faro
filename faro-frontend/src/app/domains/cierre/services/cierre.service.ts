import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { Cierre, MesDelCierre } from '../models/cierre.model';

/**
 * Cierre y reapertura de mes (D13). El mes va explícito (decisión 218): un reintento da 400 «ya está cerrado» en vez
 * de cerrar el mes siguiente, así que no lleva `claveEnvio`.
 */
@Injectable({ providedIn: 'root' })
export class CierreService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/cierre`;

  /** Los meses desde `fecha_inicio` con su estado, el siguiente a cerrar y el reabrible. */
  listar(): Observable<MesDelCierre[]> {
    return this.http.get<MesDelCierre[]>(this.url);
  }

  /**
   * Cierra `mes` (`AAAA-MM`): el siguiente a cerrar y ya terminado, con el cuadre cumplido; responde 200 con el
   * resumen. 400 con el texto de la regla que falla.
   */
  cerrar(mes: string): Observable<Cierre> {
    return this.http.post<Cierre>(`${this.url}/cerrar`, { mes });
  }

  /** Reabre el último mes cerrado, con motivo (hasta 500); borra su foto. */
  reabrir(mes: string, motivo: string): Observable<Cierre> {
    return this.http.post<Cierre>(`${this.url}/reabrir`, { mes, motivo });
  }
}

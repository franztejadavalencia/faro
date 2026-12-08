import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import {
  ActualizarNegocio,
  CambiarRegimen,
  GuardarProrrateoLineas,
  Negocio,
  ProrrateoLineas,
  RegimenVigente,
} from '../models/negocio.model';

/** Datos del negocio de la sesión, su régimen con historial y su prorrateo (D1, D2 y D4). */
@Injectable({ providedIn: 'root' })
export class NegocioService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/negocio`;

  obtener(): Observable<Negocio> {
    return this.http.get<Negocio>(this.url);
  }

  /** Nombre, NIT o criterio de prorrateo; la valuación y el mes de inicio no se envían (400). */
  actualizar(datos: ActualizarNegocio): Observable<Negocio> {
    return this.http.patch<Negocio>(this.url, datos);
  }

  /** Historial de regímenes, el más reciente primero. */
  historialRegimenes(): Observable<RegimenVigente[]> {
    return this.http.get<RegimenVigente[]>(`${this.url}/regimenes`);
  }

  /** Rige desde el día 1 de `fechaDesde`; no recalcula documentos ya emitidos. 409 si hay documentos desde esa fecha. */
  cambiarRegimen(datos: CambiarRegimen): Observable<RegimenVigente> {
    return this.http.post<RegimenVigente>(`${this.url}/regimen`, datos);
  }

  prorrateoLineas(): Observable<ProrrateoLineas> {
    return this.http.get<ProrrateoLineas>(`${this.url}/prorrateo-lineas`);
  }

  /** Reemplaza el juego completo; el backend rechaza lo que no suma 100. Rige desde el próximo cierre. */
  guardarProrrateoLineas(
    datos: GuardarProrrateoLineas,
  ): Observable<ProrrateoLineas> {
    return this.http.put<ProrrateoLineas>(
      `${this.url}/prorrateo-lineas`,
      datos,
    );
  }
}

import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { toHttpParams } from '@shared/utils/http-params.util';
import {
  CuentaDelPlan,
  Diario,
  FiltroDiario,
  FiltroMayor,
  Mayor,
} from '../models/contabilidad.model';

/** Plan de cuentas, libro diario y libro mayor (D12): solo lectura. */
@Injectable({ providedIn: 'root' })
export class ContabilidadService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/contabilidad`;

  planCuentas(): Observable<CuentaDelPlan[]> {
    return this.http.get<CuentaDelPlan[]>(`${this.url}/plan-cuentas`);
  }

  /** Por mes (por defecto el actual), paginado por asiento y en orden ascendente `(fecha, número)`. */
  diario(filtro: FiltroDiario = {}): Observable<Diario> {
    return this.http.get<Diario>(`${this.url}/diario`, {
      params: toHttpParams(filtro),
    });
  }

  /** 400 si la cuenta no lleva auxiliar y se pide un producto; 404 si la cuenta o el producto no existen. */
  mayor(filtro: FiltroMayor): Observable<Mayor> {
    return this.http.get<Mayor>(`${this.url}/mayor`, {
      params: toHttpParams(filtro),
    });
  }
}

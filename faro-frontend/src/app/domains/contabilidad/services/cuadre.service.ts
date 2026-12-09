import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { Cuadre } from '../models/contabilidad.model';

/** El cuadre del mes (D12, spec §5.10): las tres igualdades entre auxiliares, cuentas y kardex. */
@Injectable({ providedIn: 'root' })
export class CuadreService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/contabilidad/cuadre`;

  /** `mes` es `AAAA-MM`; por defecto el mes en curso. 400 si es futuro o anterior al inicio del negocio. */
  consultar(mes?: string): Observable<Cuadre> {
    const params = mes ? new HttpParams().set('mes', mes) : undefined;
    return this.http.get<Cuadre>(this.url, { params });
  }
}

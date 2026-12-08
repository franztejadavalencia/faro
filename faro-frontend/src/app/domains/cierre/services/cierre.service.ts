import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { MesDelCierre } from '../models/cierre.model';

/** Cierre mensual (D13). V1b solo lee la lista para saber cuál es el último mes cerrado; V9 trae el resto. */
@Injectable({ providedIn: 'root' })
export class CierreService {
  private readonly http = inject(HttpClient);

  /** Requiere `cierre_mensual.ver`. */
  listar(): Observable<MesDelCierre[]> {
    return this.http.get<MesDelCierre[]>(`${environment.apiUrl}/cierre`);
  }
}

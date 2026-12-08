import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { RespuestaRegistro, SolicitudRegistro } from '../models/registro.model';

/** `POST /api/registro` (público, con límite por IP, decisión 158). */
@Injectable({ providedIn: 'root' })
export class RegistroService {
  private readonly http = inject(HttpClient);

  registrar(solicitud: SolicitudRegistro): Observable<RespuestaRegistro> {
    return this.http.post<RespuestaRegistro>(
      `${environment.apiUrl}/registro`,
      solicitud,
    );
  }
}

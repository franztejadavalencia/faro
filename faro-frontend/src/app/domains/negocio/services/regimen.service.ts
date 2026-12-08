import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { RegimenTributario } from '../models/regimen.model';

/** Catálogo de regímenes con sus tasas (spec §5.1). V1b suma el cambio de régimen y su historial. */
@Injectable({ providedIn: 'root' })
export class RegimenService {
  private readonly http = inject(HttpClient);

  /** Público: el formulario de registro lo lee antes de tener sesión. */
  catalogo(): Observable<RegimenTributario[]> {
    return this.http.get<RegimenTributario[]>(
      `${environment.apiUrl}/regimenes-tributarios`,
    );
  }
}

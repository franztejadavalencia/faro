import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { PersonaBuscada } from '../models/usuario.model';

/** Buscador de personas del negocio (`usuarios.crear`, decisión 43). */
@Injectable({ providedIn: 'root' })
export class PersonaService {
  private readonly http = inject(HttpClient);

  buscar(q: string): Observable<PersonaBuscada[]> {
    return this.http.get<PersonaBuscada[]>(`${environment.apiUrl}/personas`, {
      params: new HttpParams().set('q', q),
    });
  }
}

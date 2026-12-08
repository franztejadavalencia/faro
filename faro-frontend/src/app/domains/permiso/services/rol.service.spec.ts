import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { RolService } from './rol.service';

describe('RolService', () => {
  let http: HttpTestingController;
  let s: RolService;
  const api = `${environment.apiUrl}/roles`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    s = TestBed.inject(RolService);
  });
  afterEach(() => http.verify());

  it('lista, crea, actualiza y elimina con las rutas de B6', () => {
    s.listar().subscribe();
    http.expectOne(api).flush([]);

    s.crear({ nombre: 'Cajero' }).subscribe();
    let r = http.expectOne(api);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual({ nombre: 'Cajero' });
    r.flush({});

    s.actualizar(5, { descripcion: 'x' }).subscribe();
    r = http.expectOne(`${api}/5`);
    expect(r.request.method).toBe('PATCH');
    r.flush({});

    s.eliminar(5).subscribe();
    r = http.expectOne(`${api}/5`);
    expect(r.request.method).toBe('DELETE');
    r.flush(null);
  });

  it('lee la matriz y la guarda con el conjunto completo en `permisos`', () => {
    s.matriz(5).subscribe();
    let r = http.expectOne(`${api}/5/permisos`);
    expect(r.request.method).toBe('GET');
    r.flush({});

    s.guardarPermisos(5, [{ modulo: 'pos', opcion: 'ver' }]).subscribe();
    r = http.expectOne(`${api}/5/permisos`);
    expect(r.request.method).toBe('PUT');
    expect(r.request.body).toEqual({
      permisos: [{ modulo: 'pos', opcion: 'ver' }],
    });
    r.flush({});
  });
});

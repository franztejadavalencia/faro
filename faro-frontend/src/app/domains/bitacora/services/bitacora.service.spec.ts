import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { BitacoraService } from './bitacora.service';

describe('BitacoraService', () => {
  let http: HttpTestingController;
  let s: BitacoraService;
  const api = `${environment.apiUrl}/bitacora`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    s = TestBed.inject(BitacoraService);
  });
  afterEach(() => http.verify());

  it('manda solo los filtros con valor', () => {
    s.listar({
      idUsuario: 3,
      evento: 'LOGIN_OK',
      desde: '2026-12-01',
      hasta: null,
      pagina: 2,
      tamano: 50,
    }).subscribe();
    const r = http.expectOne((x) => x.url === api);
    expect(r.request.method).toBe('GET');
    expect(r.request.params.keys().sort()).toEqual([
      'desde',
      'evento',
      'idUsuario',
      'pagina',
      'tamano',
    ]);
    expect(r.request.params.get('idUsuario')).toBe('3');
    expect(r.request.params.get('desde')).toBe('2026-12-01');
    r.flush({ items: [], total: 0, pagina: 2, tamano: 50 });
  });

  it('sin filtros no manda parámetros', () => {
    s.listar().subscribe();
    const r = http.expectOne((x) => x.url === api);
    expect(r.request.params.keys()).toEqual([]);
    r.flush({ items: [], total: 0, pagina: 1, tamano: 50 });
  });

  it('pide los eventos al backend', () => {
    s.eventos().subscribe();
    http.expectOne(`${api}/eventos`).flush([]);
  });
});

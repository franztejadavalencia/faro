import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { InventarioService } from './inventario.service';

describe('InventarioService', () => {
  let http: HttpTestingController;
  const api = environment.apiUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('pide el stock con sus filtros y omite lo vacío', () => {
    TestBed.inject(InventarioService)
      .stock({
        q: 'lec',
        idLinea: 2,
        soloBajoMinimo: true,
        pagina: 3,
        tamano: 50,
      })
      .subscribe();
    const r = http.expectOne((x) => x.url === `${api}/inventario/stock`);
    expect(r.request.method).toBe('GET');
    expect(r.request.params.get('q')).toBe('lec');
    expect(r.request.params.get('idLinea')).toBe('2');
    expect(r.request.params.get('soloBajoMinimo')).toBe('true');
    expect(r.request.params.get('pagina')).toBe('3');
    r.flush({});

    TestBed.inject(InventarioService).stock({ q: '' }).subscribe();
    const s = http.expectOne((x) => x.url === `${api}/inventario/stock`);
    expect(s.request.params.keys().length).toBe(0);
    s.flush({});
  });

  it('pide el kardex del producto con el rango', () => {
    TestBed.inject(InventarioService)
      .kardex(7, { desde: '2026-12-01', hasta: '2026-12-08', pagina: 2 })
      .subscribe();
    const r = http.expectOne((x) => x.url === `${api}/inventario/kardex/7`);
    expect(r.request.params.get('desde')).toBe('2026-12-01');
    expect(r.request.params.get('hasta')).toBe('2026-12-08');
    expect(r.request.params.get('pagina')).toBe('2');
    r.flush({});
  });

  it('sin rango, el kardex no envía fechas (el backend usa el mes en curso)', () => {
    TestBed.inject(InventarioService).kardex(7).subscribe();
    const r = http.expectOne((x) => x.url === `${api}/inventario/kardex/7`);
    expect(r.request.params.has('desde')).toBeFalse();
    expect(r.request.params.has('hasta')).toBeFalse();
    r.flush({});
  });
});

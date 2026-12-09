import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { AjusteInventarioService } from './ajuste-inventario.service';

describe('AjusteInventarioService', () => {
  let http: HttpTestingController;
  const api = `${environment.apiUrl}/ajustes-inventario`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lista con rango, tipo y anulados; omite lo vacío', () => {
    TestBed.inject(AjusteInventarioService)
      .listar({
        desde: '2026-12-01',
        hasta: '2026-12-31',
        tipo: 'MERMA',
        incluirAnulados: true,
        pagina: 2,
      })
      .subscribe();
    const r = http.expectOne((x) => x.url === api);
    expect(r.request.params.get('desde')).toBe('2026-12-01');
    expect(r.request.params.get('tipo')).toBe('MERMA');
    expect(r.request.params.get('incluirAnulados')).toBe('true');
    expect(r.request.params.get('pagina')).toBe('2');
    r.flush({});
    TestBed.inject(AjusteInventarioService).listar().subscribe();
    const s = http.expectOne((x) => x.url === api);
    expect(s.request.params.keys().length).toBe(0);
    s.flush({});
  });

  it('obtiene, crea y anula un ajuste', () => {
    const s = TestBed.inject(AjusteInventarioService);
    s.obtener(5).subscribe();
    http.expectOne(`${api}/5`).flush({});
    const nuevo = {
      tipo: 'MERMA' as const,
      fecha: '2026-12-08',
      motivo: 'Se cayó',
      lineas: [{ idProducto: 7, cantidad: '1.000' }],
    };
    s.crear(nuevo).subscribe();
    const c = http.expectOne(api);
    expect(c.request.method).toBe('POST');
    expect(c.request.body).toEqual(nuevo);
    c.flush({});
    s.anular(5, 'Error de conteo').subscribe();
    const a = http.expectOne(`${api}/5/anular`);
    expect(a.request.method).toBe('POST');
    expect(a.request.body).toEqual({ motivo: 'Error de conteo' });
    a.flush({});
  });
});

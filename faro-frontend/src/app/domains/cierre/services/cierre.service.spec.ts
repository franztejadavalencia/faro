import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { CierreService } from './cierre.service';

describe('CierreService', () => {
  let http: HttpTestingController;
  const api = `${environment.apiUrl}/cierre`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lista los meses', () => {
    TestBed.inject(CierreService).listar().subscribe();
    const r = http.expectOne(api);
    expect(r.request.method).toBe('GET');
    r.flush([]);
  });

  it('cierra el mes pedido, sin clave de envío', () => {
    TestBed.inject(CierreService).cerrar('2026-11').subscribe();
    const r = http.expectOne(`${api}/cerrar`);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual({ mes: '2026-11' });
    r.flush({ periodo: {}, resumen: null });
  });

  it('reabre el mes pedido con su motivo', () => {
    TestBed.inject(CierreService)
      .reabrir('2026-11', 'Faltó una compra')
      .subscribe();
    const r = http.expectOne(`${api}/reabrir`);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual({
      mes: '2026-11',
      motivo: 'Faltó una compra',
    });
    r.flush({ periodo: {}, resumen: null });
  });
});

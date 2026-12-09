import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { ContabilidadService } from './contabilidad.service';
import { CuadreService } from './cuadre.service';

describe('ContabilidadService y CuadreService', () => {
  let http: HttpTestingController;
  const api = `${environment.apiUrl}/contabilidad`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('pide el plan de cuentas', () => {
    TestBed.inject(ContabilidadService).planCuentas().subscribe();
    const r = http.expectOne(`${api}/plan-cuentas`);
    expect(r.request.method).toBe('GET');
    r.flush([]);
  });

  it('pide el diario con mes, tipo y página; omite lo vacío', () => {
    const s = TestBed.inject(ContabilidadService);
    s.diario({
      mes: '2026-12',
      tipo: 'REVERSION',
      pagina: 3,
      tamano: 50,
    }).subscribe();
    const r = http.expectOne((x) => x.url === `${api}/diario`);
    expect(r.request.params.get('mes')).toBe('2026-12');
    expect(r.request.params.get('tipo')).toBe('REVERSION');
    expect(r.request.params.get('pagina')).toBe('3');
    r.flush({});
    s.diario().subscribe();
    const t = http.expectOne((x) => x.url === `${api}/diario`);
    expect(t.request.params.keys().length).toBe(0);
    t.flush({});
  });

  it('pide el mayor con la cuenta, el producto y el rango', () => {
    TestBed.inject(ContabilidadService)
      .mayor({
        idCuenta: 4,
        idProducto: 7,
        desde: '2026-01-01',
        hasta: '2026-12-09',
        pagina: 2,
      })
      .subscribe();
    const r = http.expectOne((x) => x.url === `${api}/mayor`);
    expect(r.request.params.get('idCuenta')).toBe('4');
    expect(r.request.params.get('idProducto')).toBe('7');
    expect(r.request.params.get('desde')).toBe('2026-01-01');
    expect(r.request.params.get('hasta')).toBe('2026-12-09');
    expect(r.request.params.get('pagina')).toBe('2');
    r.flush({});
  });

  it('pide el cuadre del mes; sin mes, deja que el backend use el actual', () => {
    const s = TestBed.inject(CuadreService);
    s.consultar('2026-11').subscribe();
    const r = http.expectOne((x) => x.url === `${api}/cuadre`);
    expect(r.request.params.get('mes')).toBe('2026-11');
    r.flush({});
    s.consultar().subscribe();
    const t = http.expectOne((x) => x.url === `${api}/cuadre`);
    expect(t.request.params.has('mes')).toBeFalse();
    t.flush({});
  });
});

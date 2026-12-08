import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { CierreService } from '../../cierre/services/cierre.service';
import { CategoriaGastoService } from './categoria-gasto.service';
import { NegocioService } from './negocio.service';

describe('NegocioService, CategoriaGastoService y CierreService', () => {
  let http: HttpTestingController;
  const api = environment.apiUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lee y actualiza el negocio (NIT null lo borra)', () => {
    const s = TestBed.inject(NegocioService);
    s.obtener().subscribe();
    http.expectOne(`${api}/negocio`).flush({});
    s.actualizar({ nombre: 'Mi tienda', nit: null }).subscribe();
    const r = http.expectOne(`${api}/negocio`);
    expect(r.request.method).toBe('PATCH');
    expect(r.request.body).toEqual({ nombre: 'Mi tienda', nit: null });
    r.flush({});
  });

  it('historial y cambio de régimen', () => {
    const s = TestBed.inject(NegocioService);
    s.historialRegimenes().subscribe();
    http.expectOne(`${api}/negocio/regimenes`).flush([]);
    s.cambiarRegimen({
      regimen: 'SIMPLIFICADO',
      fechaDesde: '2026-12-01',
    }).subscribe();
    const r = http.expectOne(`${api}/negocio/regimen`);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual({
      regimen: 'SIMPLIFICADO',
      fechaDesde: '2026-12-01',
    });
    r.flush({});
  });

  it('prorrateo por línea: GET y PUT con el juego completo', () => {
    const s = TestBed.inject(NegocioService);
    s.prorrateoLineas().subscribe();
    http.expectOne(`${api}/negocio/prorrateo-lineas`).flush({});
    s.guardarProrrateoLineas({
      porcentajes: [{ idLinea: 1, porcentaje: '100.00' }],
    }).subscribe();
    const r = http.expectOne(`${api}/negocio/prorrateo-lineas`);
    expect(r.request.method).toBe('PUT');
    expect(r.request.body.porcentajes.length).toBe(1);
    r.flush({});
  });

  it('categorías: lista con y sin inactivas, crea, renombra, desactiva y reactiva', () => {
    const s = TestBed.inject(CategoriaGastoService);
    s.listar().subscribe();
    const sin = http.expectOne((x) => x.url === `${api}/categorias-gasto`);
    expect(sin.request.params.has('incluirInactivas')).toBeFalse();
    sin.flush([]);
    s.listar(true).subscribe();
    const l = http.expectOne((x) => x.url === `${api}/categorias-gasto`);
    expect(l.request.params.get('incluirInactivas')).toBe('true');
    l.flush([]);
    s.crear('Luz').subscribe();
    const c = http.expectOne(`${api}/categorias-gasto`);
    expect(c.request.method).toBe('POST');
    expect(c.request.body).toEqual({ nombre: 'Luz' });
    c.flush({});
    s.renombrar(3, 'Agua').subscribe();
    const p = http.expectOne(`${api}/categorias-gasto/3`);
    expect(p.request.method).toBe('PATCH');
    p.flush({});
    s.desactivar(3).subscribe();
    expect(http.expectOne(`${api}/categorias-gasto/3`).request.method).toBe(
      'DELETE',
    );
    s.reactivar(3).subscribe();
    const re = http.expectOne(`${api}/categorias-gasto/3/reactivar`);
    expect(re.request.method).toBe('POST');
  });

  it('cierre: lista los meses', () => {
    TestBed.inject(CierreService).listar().subscribe();
    expect(http.expectOne(`${api}/cierre`).request.method).toBe('GET');
  });
});

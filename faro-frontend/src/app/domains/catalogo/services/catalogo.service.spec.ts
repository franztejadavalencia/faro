import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { LineaService } from './linea.service';
import { ProductoService } from './producto.service';

describe('LineaService y ProductoService', () => {
  let http: HttpTestingController;
  const api = environment.apiUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lista líneas con búsqueda y página; omite lo vacío', () => {
    TestBed.inject(LineaService)
      .listar({ q: 'lác', incluirInactivas: true, pagina: 2, tamano: 50 })
      .subscribe();
    const r = http.expectOne((x) => x.url === `${api}/lineas`);
    expect(r.request.params.get('q')).toBe('lác');
    expect(r.request.params.get('incluirInactivas')).toBe('true');
    expect(r.request.params.get('pagina')).toBe('2');
    r.flush({ items: [], total: 0, pagina: 2, tamano: 50 });
    TestBed.inject(LineaService).listar({ q: '' }).subscribe();
    const s = http.expectOne((x) => x.url === `${api}/lineas`);
    expect(s.request.params.has('q')).toBeFalse();
    s.flush({});
  });

  it('crea, renombra, desactiva y reactiva una línea', () => {
    const s = TestBed.inject(LineaService);
    s.crear('Lácteos').subscribe();
    const c = http.expectOne(`${api}/lineas`);
    expect(c.request.method).toBe('POST');
    expect(c.request.body).toEqual({ nombre: 'Lácteos' });
    c.flush({});
    s.renombrar(4, 'Quesos').subscribe();
    const p = http.expectOne(`${api}/lineas/4`);
    expect(p.request.method).toBe('PATCH');
    expect(p.request.body).toEqual({ nombre: 'Quesos' });
    p.flush({});
    s.desactivar(4).subscribe();
    expect(http.expectOne(`${api}/lineas/4`).request.method).toBe('DELETE');
    s.reactivar(4).subscribe();
    expect(http.expectOne(`${api}/lineas/4/reactivar`).request.method).toBe(
      'POST',
    );
  });

  it('lista productos con línea, búsqueda e inactivos', () => {
    TestBed.inject(ProductoService)
      .listar({ q: 'leche', idLinea: 3, incluirInactivos: true })
      .subscribe();
    const r = http.expectOne((x) => x.url === `${api}/productos`);
    expect(r.request.params.get('idLinea')).toBe('3');
    expect(r.request.params.get('incluirInactivos')).toBe('true');
    r.flush({});
  });

  it('crea y actualiza un producto con todo como texto', () => {
    const s = TestBed.inject(ProductoService);
    s.crear({
      codigo: 'L1',
      nombre: 'Leche',
      idLinea: 1,
      unidad: 'LITRO',
      precioVenta: '8.50',
      stockMinimo: '2.500',
    }).subscribe();
    const c = http.expectOne(`${api}/productos`);
    expect(c.request.body.precioVenta).toBe('8.50');
    c.flush({});
    s.actualizar(9, { nombre: 'Leche entera' }).subscribe();
    const p = http.expectOne(`${api}/productos/9`);
    expect(p.request.method).toBe('PATCH');
    p.flush({});
    s.desactivar(9).subscribe();
    expect(http.expectOne(`${api}/productos/9`).request.method).toBe('DELETE');
    s.reactivar(9).subscribe();
    expect(http.expectOne(`${api}/productos/9/reactivar`).request.method).toBe(
      'POST',
    );
    s.obtener(9).subscribe();
    http.expectOne(`${api}/productos/9`).flush({});
  });
});

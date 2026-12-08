import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { ProveedorService } from './proveedor.service';

describe('ProveedorService', () => {
  let http: HttpTestingController;
  let s: ProveedorService;
  const api = `${environment.apiUrl}/proveedores`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    s = TestBed.inject(ProveedorService);
  });
  afterEach(() => http.verify());

  it('lista con búsqueda, inactivos y página; omite lo vacío', () => {
    s.listar({ q: 'lác', incluirInactivos: true, pagina: 2 }).subscribe();
    const r = http.expectOne((x) => x.url === api);
    expect(r.request.params.get('q')).toBe('lác');
    expect(r.request.params.get('incluirInactivos')).toBe('true');
    expect(r.request.params.get('pagina')).toBe('2');
    r.flush({});
    s.listar({ q: '' }).subscribe();
    const v = http.expectOne((x) => x.url === api);
    expect(v.request.params.has('q')).toBeFalse();
    v.flush({});
  });

  it('busca personas en la ruta propia del proveedor', () => {
    s.buscarPersonas('ros').subscribe();
    const r = http.expectOne((x) => x.url === `${api}/personas`);
    expect(r.request.method).toBe('GET');
    expect(r.request.params.get('q')).toBe('ros');
    r.flush([]);
  });

  it('crea con una persona existente o con una nueva', () => {
    s.crear({ idPersona: 5, notas: 'Entrega los lunes' }).subscribe();
    const a = http.expectOne(api);
    expect(a.request.method).toBe('POST');
    expect(a.request.body).toEqual({
      idPersona: 5,
      notas: 'Entrega los lunes',
    });
    a.flush({});
    s.crear({
      persona: { tipo: 'JURIDICA', nombre: 'Lácteos SRL' },
    }).subscribe();
    const b = http.expectOne(api);
    expect(b.request.body.persona.tipo).toBe('JURIDICA');
    b.flush({});
  });

  it('actualiza, obtiene, desactiva y reactiva', () => {
    s.actualizar(3, {
      notas: 'x',
      persona: { telefono: '70000000' },
    }).subscribe();
    const p = http.expectOne(`${api}/3`);
    expect(p.request.method).toBe('PATCH');
    p.flush({});
    s.obtener(3).subscribe();
    http.expectOne(`${api}/3`).flush({});
    s.desactivar(3).subscribe();
    expect(http.expectOne(`${api}/3`).request.method).toBe('DELETE');
    s.reactivar(3).subscribe();
    expect(http.expectOne(`${api}/3/reactivar`).request.method).toBe('POST');
  });
});

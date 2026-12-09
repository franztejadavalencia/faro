import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { CrearCompra } from '../models/compra.model';
import { CompraService } from './compra.service';

const COMPRA: CrearCompra = {
  fecha: '2026-12-08',
  conFactura: true,
  numeroFactura: '1234',
  medioPago: 'EFECTIVO',
  claveEnvio: '0f8fad5b-d9cb-469f-a165-70867728950e',
  lineas: [{ idProducto: 7, cantidad: '3', importe: '100.00' }],
};

describe('CompraService', () => {
  let http: HttpTestingController;
  const api = `${environment.apiUrl}/compras`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lista con rango, proveedor y anuladas; omite lo vacío', () => {
    TestBed.inject(CompraService)
      .listar({
        desde: '2026-12-01',
        hasta: '2026-12-31',
        idProveedor: 4,
        incluirAnulados: true,
        pagina: 2,
      })
      .subscribe();
    const r = http.expectOne((x) => x.url === api);
    expect(r.request.params.get('desde')).toBe('2026-12-01');
    expect(r.request.params.get('idProveedor')).toBe('4');
    expect(r.request.params.get('incluirAnulados')).toBe('true');
    expect(r.request.params.get('pagina')).toBe('2');
    r.flush({});
    TestBed.inject(CompraService).listar().subscribe();
    const s = http.expectOne((x) => x.url === api);
    expect(s.request.params.keys().length).toBe(0);
    s.flush({});
  });

  it('obtiene una compra y la anula con su motivo', () => {
    const s = TestBed.inject(CompraService);
    s.obtener(5).subscribe();
    http.expectOne(`${api}/5`).flush({});
    s.anular(5, 'Se cargó dos veces').subscribe();
    const a = http.expectOne(`${api}/5/anular`);
    expect(a.request.method).toBe('POST');
    expect(a.request.body).toEqual({ motivo: 'Se cargó dos veces' });
    a.flush({});
  });

  it('registra mandando la clave en el cuerpo; 201 es nueva', () => {
    let resultado: unknown;
    TestBed.inject(CompraService)
      .crear(COMPRA)
      .subscribe((r) => (resultado = r));
    const r = http.expectOne(api);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual(COMPRA);
    expect(r.request.body.claveEnvio).toBe(COMPRA.claveEnvio);
    r.flush({ idCompra: 9, numero: 3 }, { status: 201, statusText: 'Created' });
    expect(resultado).toEqual({
      compra: { idCompra: 9, numero: 3 },
      repetida: false,
    });
  });

  it('200 es la compra ya guardada con esa clave: repetida', () => {
    let resultado: { repetida: boolean } | undefined;
    TestBed.inject(CompraService)
      .crear(COMPRA)
      .subscribe((r) => (resultado = r));
    http
      .expectOne(api)
      .flush({ idCompra: 9, numero: 3 }, { status: 200, statusText: 'OK' });
    expect(resultado?.repetida).toBeTrue();
  });
});

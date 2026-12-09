import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { CrearVentaResumida } from '../models/venta.model';
import { VentaService } from './venta.service';

const VENTA: CrearVentaResumida = {
  fecha: '2026-12-08',
  idUsuario: 3,
  medioPago: 'BANCO',
  claveEnvio: '0f8fad5b-d9cb-469f-a165-70867728950e',
  lineas: [{ idProducto: 7, cantidad: '2', importe: '25.50' }],
};

describe('VentaService', () => {
  let http: HttpTestingController;
  const api = `${environment.apiUrl}/ventas`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lista con rango, empleado, tipo y anuladas; omite lo vacío', () => {
    TestBed.inject(VentaService)
      .listar({
        desde: '2026-12-01',
        hasta: '2026-12-09',
        idUsuario: 3,
        tipo: 'POS',
        incluirAnulados: true,
        pagina: 2,
      })
      .subscribe();
    const r = http.expectOne((x) => x.url === api);
    expect(r.request.params.get('desde')).toBe('2026-12-01');
    expect(r.request.params.get('idUsuario')).toBe('3');
    expect(r.request.params.get('tipo')).toBe('POS');
    expect(r.request.params.get('incluirAnulados')).toBe('true');
    expect(r.request.params.get('pagina')).toBe('2');
    r.flush({});
    TestBed.inject(VentaService).listar().subscribe();
    const s = http.expectOne((x) => x.url === api);
    expect(s.request.params.keys().length).toBe(0);
    s.flush({});
  });

  it('obtiene una venta y la anula con su motivo', () => {
    const s = TestBed.inject(VentaService);
    s.obtener(5).subscribe();
    http.expectOne(`${api}/5`).flush({});
    s.anular(5, 'Cobro duplicado').subscribe();
    const a = http.expectOne(`${api}/5/anular`);
    expect(a.request.method).toBe('POST');
    expect(a.request.body).toEqual({ motivo: 'Cobro duplicado' });
    a.flush({});
  });

  it('registra la resumida mandando la clave en el cuerpo; 201 es nueva', () => {
    let resultado: unknown;
    TestBed.inject(VentaService)
      .crearResumida(VENTA)
      .subscribe((r) => (resultado = r));
    const r = http.expectOne(api);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual(VENTA);
    r.flush({ idVenta: 9, numero: 3 }, { status: 201, statusText: 'Created' });
    expect(resultado).toEqual({
      venta: { idVenta: 9, numero: 3 },
      repetida: false,
    });
  });

  it('200 es la venta ya guardada con esa clave: repetida', () => {
    let resultado: { repetida: boolean } | undefined;
    TestBed.inject(VentaService)
      .crearResumida(VENTA)
      .subscribe((r) => (resultado = r));
    http
      .expectOne(api)
      .flush({ idVenta: 9, numero: 3 }, { status: 200, statusText: 'OK' });
    expect(resultado?.repetida).toBeTrue();
  });
});

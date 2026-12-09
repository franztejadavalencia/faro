import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { CrearVentaPos } from '../models/pos.model';
import { PosService } from './pos.service';

const VENTA: CrearVentaPos = {
  claveEnvio: '0f8fad5b-d9cb-469f-a165-70867728950e',
  medioPago: 'EFECTIVO',
  lineas: [{ idProducto: 7, cantidad: '2' }],
};

describe('PosService', () => {
  let http: HttpTestingController;
  const api = `${environment.apiUrl}/pos/ventas`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('registra mandando la clave en el cuerpo y sin precio ni fecha; 201 es nueva', () => {
    let resultado: unknown;
    TestBed.inject(PosService)
      .crearVenta(VENTA)
      .subscribe((r) => (resultado = r));
    const r = http.expectOne(api);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual(VENTA);
    expect('fecha' in r.request.body).toBeFalse();
    expect('precio' in r.request.body.lineas[0]).toBeFalse();
    r.flush({ idVenta: 9, numero: 3 }, { status: 201, statusText: 'Created' });
    expect(resultado).toEqual({
      comprobante: { idVenta: 9, numero: 3 },
      repetida: false,
    });
  });

  it('200 es la venta ya guardada con esa clave: repetida', () => {
    let resultado: { repetida: boolean } | undefined;
    TestBed.inject(PosService)
      .crearVenta(VENTA)
      .subscribe((r) => (resultado = r));
    http
      .expectOne(api)
      .flush({ idVenta: 9, numero: 3 }, { status: 200, statusText: 'OK' });
    expect(resultado?.repetida).toBeTrue();
  });

  it('pide el comprobante de una venta', () => {
    TestBed.inject(PosService).comprobante(9).subscribe();
    const r = http.expectOne(`${api}/9`);
    expect(r.request.method).toBe('GET');
    r.flush({});
  });
});

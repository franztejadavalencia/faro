import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { RegimenService } from '../../negocio/services/regimen.service';
import { RegistroService } from './registro.service';

describe('RegistroService y RegimenService.catalogo', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('registra con POST /registro y el cuerpo tal cual', () => {
    const solicitud = {
      negocio: {
        nombre: 'Tienda',
        metodoValuacion: 'PPP',
        regimen: 'GENERAL',
        fechaInicio: '2026-12-01',
      },
      dueno: {
        nombre: 'Ana',
        correo: 'ana@correo.com',
        clave: 'una-clave-larga',
      },
    } as const;
    let respuesta: unknown;
    TestBed.inject(RegistroService)
      .registrar(solicitud as never)
      .subscribe((r) => (respuesta = r));
    const r = http.expectOne(`${environment.apiUrl}/registro`);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual(solicitud);
    r.flush({ idNegocio: 3, usuario: 'ana@correo.com' });
    expect(respuesta).toEqual({ idNegocio: 3, usuario: 'ana@correo.com' });
  });

  it('el catálogo de regímenes se lee de GET /regimenes-tributarios', () => {
    TestBed.inject(RegimenService).catalogo().subscribe();
    const r = http.expectOne(`${environment.apiUrl}/regimenes-tributarios`);
    expect(r.request.method).toBe('GET');
    r.flush([]);
  });
});

import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { SessionService } from '@services/auth/session.service';
import { respuestaSesion } from '../../../../testing/sesion-prueba';
import { Cuenta2faService } from './cuenta-2fa.service';

describe('Cuenta2faService', () => {
  let http: HttpTestingController;
  let s: Cuenta2faService;
  let guardar: jasmine.Spy;
  const api = `${environment.apiUrl}/cuenta/2fa`;

  beforeEach(() => {
    guardar = jasmine.createSpy('guardar');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { guardar } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    s = TestBed.inject(Cuenta2faService);
  });
  afterEach(() => http.verify());

  it('lee el estado y pide el QR con la clave actual', () => {
    s.estado().subscribe();
    http.expectOne(api).flush({ activo: false, codigosRespaldoRestantes: 0 });
    s.configurar('Clave1234').subscribe();
    const r = http.expectOne(`${api}/configurar`);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual({ clave: 'Clave1234' });
    r.flush({});
  });

  it('activar guarda la sesión nueva ANTES de entregar los códigos de respaldo', () => {
    const orden: string[] = [];
    guardar.and.callFake(() => orden.push('guardar'));
    s.activar('123456').subscribe((r) =>
      orden.push(`codigos:${r.codigosRespaldo.length}`),
    );
    const r = http.expectOne(`${api}/activar`);
    expect(r.request.body).toEqual({ codigo: '123456' });
    const respuesta = {
      ...respuestaSesion(),
      codigosRespaldo: ['AAAAA-BBBBB', 'CCCCC-DDDDD'],
    };
    r.flush(respuesta);
    expect(orden).toEqual(['guardar', 'codigos:2']);
    expect(guardar).toHaveBeenCalledOnceWith(
      jasmine.objectContaining({ token: respuesta.token }),
    );
  });

  it('desactivar guarda la sesión nueva antes de emitir', () => {
    const orden: string[] = [];
    guardar.and.callFake(() => orden.push('guardar'));
    s.desactivar('Clave1234', '123456').subscribe(() =>
      orden.push('respuesta'),
    );
    const r = http.expectOne(`${api}/desactivar`);
    expect(r.request.body).toEqual({ clave: 'Clave1234', codigo: '123456' });
    r.flush(respuestaSesion());
    expect(orden).toEqual(['guardar', 'respuesta']);
  });

  it('un error al activar no toca la sesión', () => {
    s.activar('000000').subscribe({ error: () => undefined });
    http
      .expectOne(`${api}/activar`)
      .flush(
        { message: 'Código incorrecto' },
        { status: 400, statusText: 'Bad Request' },
      );
    expect(guardar).not.toHaveBeenCalled();
  });

  it('regenerar devuelve solo los códigos y no cambia la sesión', () => {
    let codigos: string[] = [];
    s.regenerarCodigos('Clave1234', 'ABCDE-FGHJK').subscribe(
      (c) => (codigos = c),
    );
    const r = http.expectOne(`${api}/codigos-respaldo`);
    expect(r.request.body).toEqual({
      clave: 'Clave1234',
      codigo: 'ABCDE-FGHJK',
    });
    r.flush({ codigosRespaldo: ['X', 'Y'] });
    expect(codigos).toEqual(['X', 'Y']);
    expect(guardar).not.toHaveBeenCalled();
  });
});

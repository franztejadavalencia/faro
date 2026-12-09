import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { PlataformaService } from './plataforma.service';

describe('PlataformaService', () => {
  const url = `${environment.apiUrl}/plataforma`;
  let servicio: PlataformaService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(PlataformaService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const peticion = (ruta: string) =>
    http.expectOne((r) => r.url === `${url}${ruta}`);

  it('lista los negocios mandando solo los filtros con valor', () => {
    servicio.negocios({ estado: null, q: '', pagina: 2 }).subscribe();
    const { request } = peticion('/negocios');
    expect(request.method).toBe('GET');
    expect(request.params.keys()).toEqual(['pagina']);
  });

  it('cada acción va a su ruta con su cuerpo', () => {
    const casos: [() => void, string, object][] = [
      [
        () => servicio.suspender(3, 'Impago').subscribe(),
        '/negocios/3/suspender',
        { motivo: 'Impago' },
      ],
      [
        () => servicio.activar(3).subscribe(),
        '/negocios/3/activar',
        { motivo: undefined },
      ],
      [
        () => servicio.restablecerClave(3, '123456', 'Olvido').subscribe(),
        '/negocios/3/dueno/restablecer-clave',
        { codigo: '123456', motivo: 'Olvido' },
      ],
      [
        () => servicio.desbloquear(3).subscribe(),
        '/negocios/3/dueno/desbloquear',
        { motivo: undefined },
      ],
      [
        () => servicio.restablecer2fa(3, '123456', 'Perdió').subscribe(),
        '/negocios/3/dueno/restablecer-2fa',
        { codigo: '123456', motivo: 'Perdió' },
      ],
    ];
    for (const [llamar, ruta, cuerpo] of casos) {
      llamar();
      const { request } = peticion(ruta);
      expect(request.method).toBe('POST');
      expect(request.body).toEqual(cuerpo);
    }
  });

  it('la bitácora de plataforma lleva sus filtros', () => {
    servicio.bitacora({ idNegocio: 4, evento: 'LOGIN_OK' }).subscribe();
    const { request } = peticion('/bitacora');
    expect(request.params.get('idNegocio')).toBe('4');
    expect(request.params.get('evento')).toBe('LOGIN_OK');
  });
});

import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { PersonaService } from './persona.service';
import { UsuarioService } from './usuario.service';

describe('UsuarioService y PersonaService', () => {
  let http: HttpTestingController;
  const api = `${environment.apiUrl}`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lista por estado', () => {
    TestBed.inject(UsuarioService).listar('INACTIVOS').subscribe();
    const r = http.expectOne((x) => x.url === `${api}/usuarios`);
    expect(r.request.method).toBe('GET');
    expect(r.request.params.get('estado')).toBe('INACTIVOS');
    r.flush([]);
  });

  it('crea con persona existente o con persona nueva', () => {
    const s = TestBed.inject(UsuarioService);
    s.crear({
      idPersona: 5,
      usuario: 'a@x.com',
      claveTemporal: 'Clave1234',
      idRolUsuario: 2,
    }).subscribe();
    const r = http.expectOne(`${api}/usuarios`);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual({
      idPersona: 5,
      usuario: 'a@x.com',
      claveTemporal: 'Clave1234',
      idRolUsuario: 2,
    });
    r.flush({});
  });

  it('actualiza, restablece, desbloquea y da de baja con las rutas del backend', () => {
    const s = TestBed.inject(UsuarioService);
    s.actualizar(7, { idRolUsuario: 3 }).subscribe();
    let r = http.expectOne(`${api}/usuarios/7`);
    expect(r.request.method).toBe('PATCH');
    expect(r.request.body).toEqual({ idRolUsuario: 3 });
    r.flush({});

    s.restablecerClave(7, 'Nueva1234').subscribe();
    r = http.expectOne(`${api}/usuarios/7/restablecer-clave`);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual({ claveTemporal: 'Nueva1234' });
    r.flush(null);

    s.desbloquear(7).subscribe();
    r = http.expectOne(`${api}/usuarios/7/desbloquear`);
    expect(r.request.method).toBe('POST');
    r.flush(null);

    s.darDeBaja(7).subscribe();
    r = http.expectOne(`${api}/usuarios/7`);
    expect(r.request.method).toBe('DELETE');
    r.flush(null);
  });

  it('busca personas con el texto en `q`', () => {
    TestBed.inject(PersonaService).buscar('ro').subscribe();
    const r = http.expectOne((x) => x.url === `${api}/personas`);
    expect(r.request.params.get('q')).toBe('ro');
    r.flush([]);
  });
});

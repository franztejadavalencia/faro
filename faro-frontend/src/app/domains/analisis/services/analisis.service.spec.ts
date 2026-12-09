import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { AnalisisService } from './analisis.service';

describe('AnalisisService', () => {
  let http: HttpTestingController;
  const api = `${environment.apiUrl}/analisis`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('pide el estado de resultados del mes; sin mes, deja que el backend use el actual', () => {
    const s = TestBed.inject(AnalisisService);
    s.estadoResultados('2026-11').subscribe();
    const r = http.expectOne((x) => x.url === `${api}/estado-resultados`);
    expect(r.request.method).toBe('GET');
    expect(r.request.params.get('mes')).toBe('2026-11');
    r.flush({});
    s.estadoResultados().subscribe();
    const t = http.expectOne((x) => x.url === `${api}/estado-resultados`);
    expect(t.request.params.has('mes')).toBeFalse();
    t.flush({});
  });

  it('pide el ranking con el mes y el límite; omite lo que no se da', () => {
    const s = TestBed.inject(AnalisisService);
    s.ranking('2026-11', 10).subscribe();
    const r = http.expectOne((x) => x.url === `${api}/ranking`);
    expect(r.request.params.get('mes')).toBe('2026-11');
    expect(r.request.params.get('limite')).toBe('10');
    r.flush({});
    s.ranking().subscribe();
    const t = http.expectOne((x) => x.url === `${api}/ranking`);
    expect(t.request.params.keys().length).toBe(0);
    t.flush({});
  });

  it('pide el dashboard con hasta y meses; omite lo que no se da', () => {
    const s = TestBed.inject(AnalisisService);
    s.dashboard('2026-11', 12).subscribe();
    const r = http.expectOne((x) => x.url === `${api}/dashboard`);
    expect(r.request.method).toBe('GET');
    expect(r.request.params.get('hasta')).toBe('2026-11');
    expect(r.request.params.get('meses')).toBe('12');
    r.flush({});
    s.dashboard().subscribe();
    const t = http.expectOne((x) => x.url === `${api}/dashboard`);
    expect(t.request.params.keys().length).toBe(0);
    t.flush({});
  });
});

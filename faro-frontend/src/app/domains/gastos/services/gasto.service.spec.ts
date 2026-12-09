import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@environments/environment';
import { CrearGasto } from '../models/gasto.model';
import { GastoService } from './gasto.service';

const GASTO: CrearGasto = {
  fecha: '2026-12-08',
  idCategoriaGasto: 4,
  descripcion: 'Luz de diciembre',
  monto: '350.00',
  conFactura: true,
  numeroFactura: '1234',
  medioPago: 'EFECTIVO',
  esRecurrente: true,
  claveEnvio: '0f8fad5b-d9cb-469f-a165-70867728950e',
};

describe('GastoService', () => {
  let http: HttpTestingController;
  const api = `${environment.apiUrl}/gastos`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lista con rango, categoría, factura, recurrentes y anulados; omite lo vacío pero no el false', () => {
    TestBed.inject(GastoService)
      .listar({
        desde: '2026-12-01',
        hasta: '2026-12-31',
        idCategoriaGasto: 4,
        conFactura: false,
        soloRecurrentes: true,
        incluirAnulados: true,
        pagina: 2,
      })
      .subscribe();
    const r = http.expectOne((x) => x.url === api);
    expect(r.request.params.get('idCategoriaGasto')).toBe('4');
    expect(r.request.params.get('conFactura')).toBe('false');
    expect(r.request.params.get('soloRecurrentes')).toBe('true');
    expect(r.request.params.get('incluirAnulados')).toBe('true');
    expect(r.request.params.get('pagina')).toBe('2');
    r.flush({});
    TestBed.inject(GastoService).listar().subscribe();
    const s = http.expectOne((x) => x.url === api);
    expect(s.request.params.keys().length).toBe(0);
    s.flush({});
  });

  it('obtiene un gasto y lo anula con su motivo', () => {
    const s = TestBed.inject(GastoService);
    s.obtener(5).subscribe();
    http.expectOne(`${api}/5`).flush({});
    s.anular(5, 'Se cargó dos veces').subscribe();
    const a = http.expectOne(`${api}/5/anular`);
    expect(a.request.method).toBe('POST');
    expect(a.request.body).toEqual({ motivo: 'Se cargó dos veces' });
    a.flush({});
  });

  it('registra mandando la clave en el cuerpo; 201 es nuevo', () => {
    let resultado: unknown;
    TestBed.inject(GastoService)
      .crear(GASTO)
      .subscribe((r) => (resultado = r));
    const r = http.expectOne(api);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual(GASTO);
    r.flush({ idGasto: 9, numero: 3 }, { status: 201, statusText: 'Created' });
    expect(resultado).toEqual({
      gasto: { idGasto: 9, numero: 3 },
      repetida: false,
    });
  });

  it('200 es el gasto ya guardado con esa clave: repetida', () => {
    let resultado: { repetida: boolean } | undefined;
    TestBed.inject(GastoService)
      .crear(GASTO)
      .subscribe((r) => (resultado = r));
    http
      .expectOne(api)
      .flush({ idGasto: 9, numero: 3 }, { status: 200, statusText: 'OK' });
    expect(resultado?.repetida).toBeTrue();
  });

  it('pide los recurrentes con la fecha de la copia; sin fecha, deja que el backend use hoy', () => {
    const s = TestBed.inject(GastoService);
    s.recurrentes('2026-12-09').subscribe();
    const r = http.expectOne((x) => x.url === `${api}/recurrentes`);
    expect(r.request.method).toBe('GET');
    expect(r.request.params.get('fecha')).toBe('2026-12-09');
    r.flush([]);
    s.recurrentes().subscribe();
    const t = http.expectOne((x) => x.url === `${api}/recurrentes`);
    expect(t.request.params.has('fecha')).toBeFalse();
    t.flush([]);
  });

  it('copia con una fecha y sin clave de envío', () => {
    const cuerpo = {
      fecha: '2026-12-09',
      gastos: [{ idGastoOrigen: 3, monto: '400.00', esRecurrente: false }],
    };
    TestBed.inject(GastoService).copiarRecurrentes(cuerpo).subscribe();
    const r = http.expectOne(`${api}/copiar-recurrentes`);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual(cuerpo);
    expect('claveEnvio' in r.request.body).toBeFalse();
    r.flush({ copiados: [], yaCopiados: [] });
  });
});

import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import localeEs from '@angular/common/locales/es';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { NegocioService } from '../../negocio/services/negocio.service';
import { Dashboard, MesDelDashboard } from '../models/analisis.model';
import { AnalisisService } from '../services/analisis.service';
import { GraficosService } from '../services/graficos.service';
import { DashboardComponent } from './dashboard.component';

const mes = (
  m: string,
  extra: Partial<MesDelDashboard> = {},
): MesDelDashboard => ({
  mes: m,
  estado: 'CERRADO',
  avisos: [],
  regimen: { codigo: 'SIMPLIFICADO', nombre: 'Simplificado' },
  cambioDeRegimen: false,
  unidades: '100.000',
  ventaNeta: '1000.00',
  costoVenta: '600.00',
  margenContribucion: '400.00',
  mcPorcentaje: '40.00',
  gastoTotal: '600.00',
  gastoSinAsignar: '0.00',
  utilidadNeta: '-200.00',
  resultadoNegocio: '-200.00',
  variacion: {
    ventaNeta: { absoluta: '100.00', porcentaje: '11.11' },
    margenContribucion: { absoluta: '-50.00', porcentaje: '-11.11' },
    resultadoNegocio: { absoluta: '0.00', porcentaje: '0.00' },
  },
  ...extra,
});

const COMPLETO: Dashboard = {
  desde: '2026-09',
  hasta: '2026-11',
  meses: [
    mes('2026-09', { variacion: null }),
    mes('2026-10', {
      cambioDeRegimen: true,
      regimen: { codigo: 'GENERAL', nombre: 'General' },
      ventaNeta: '840.00',
    }),
    mes('2026-11', {
      estado: 'PRELIMINAR',
      avisos: ['El reparto manual por línea no suma 100.'],
      ventaNeta: '940.00',
      margenContribucion: '350.00',
      resultadoNegocio: '-250.00',
    }),
  ],
};

const quitarCostos = (m: MesDelDashboard): MesDelDashboard => {
  const c = { ...m } as Record<string, unknown>;
  for (const k of [
    'costoVenta',
    'margenContribucion',
    'mcPorcentaje',
    'utilidadNeta',
    'resultadoNegocio',
  ]) {
    delete c[k];
  }
  if (m.variacion) {
    c['variacion'] = { ventaNeta: m.variacion.ventaNeta };
  }
  return c as unknown as MesDelDashboard;
};
const SIN_COSTOS: Dashboard = {
  ...COMPLETO,
  meses: COMPLETO.meses.map(quitarCostos),
};

describe('DashboardComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let consultar: jasmine.Spy;
  let obtenerNegocio: jasmine.Spy;
  let crearGrafico: jasmine.Spy;
  let destruir: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    opts: {
      query?: Record<string, string>;
      permisos?: string[] | 'todos';
      respuesta?: Observable<Dashboard>;
    } = {},
  ) {
    const permisos = opts.permisos ?? 'todos';
    consultar = jasmine
      .createSpy('dashboard')
      .and.returnValue(opts.respuesta ?? of(COMPLETO));
    obtenerNegocio = jasmine
      .createSpy('obtener')
      .and.returnValue(of({ fechaInicio: '2026-06-01' }));
    destruir = jasmine.createSpy('destroy');
    crearGrafico = jasmine
      .createSpy('crear')
      .and.callFake(() => ({ destroy: destruir }));
    aviso = jasmine.createSpyObj('AvisoService', ['errorApi']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(opts.query ?? {}) },
          },
        },
        { provide: AnalisisService, useValue: { dashboard: consultar } },
        { provide: GraficosService, useValue: { crear: crearGrafico } },
        { provide: NegocioService, useValue: { obtener: obtenerNegocio } },
        {
          provide: SessionService,
          useValue: {
            puedeVer: (m: string) =>
              permisos === 'todos' || permisos.includes(m),
          },
        },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(DashboardComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
  };
  interface Interno {
    cambiarHasta(m: string): void;
    cambiarCantidad(n: number): void;
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;
  const configs = () =>
    crearGrafico.calls.allArgs().map(
      (a) =>
        a[1] as Record<
          string,
          any // eslint-disable-line @typescript-eslint/no-explicit-any
        >,
    );

  it('sin parámetros pide 7 meses terminando en el mes en curso', async () => {
    const f = crear();
    await asentar(f);
    expect(consultar.calls.mostRecent().args[0]).toMatch(/^\d{4}-\d{2}$/);
    expect(consultar.calls.mostRecent().args[1]).toBe(7);
    expect(obtenerNegocio).toHaveBeenCalled();
  });

  it('toma hasta y meses de la URL solo si son válidos', async () => {
    const f = crear({ query: { hasta: '2026-11', meses: '12' } });
    await asentar(f);
    expect(consultar).toHaveBeenCalledWith('2026-11', 12);
    TestBed.resetTestingModule();
    const g = crear({ query: { hasta: 'x', meses: '5' } });
    await asentar(g);
    expect(consultar.calls.mostRecent().args[0]).toMatch(/^\d{4}-\d{2}$/);
    expect(consultar.calls.mostRecent().args[1]).toBe(7);
  });

  it('no pide el negocio sin negocio.ver', async () => {
    const f = crear({ permisos: ['dashboard'] });
    await asentar(f);
    expect(obtenerNegocio).not.toHaveBeenCalled();
  });

  it('las tarjetas comparan el último mes con el anterior, con signo, ícono y texto', async () => {
    const f = crear({ query: { hasta: '2026-11' } });
    await asentar(f);
    const tarjetas = Array.from(el(f).querySelectorAll('.dash-tarjeta'));
    expect(tarjetas.length).toBe(3);
    const venta = tarjetas[0].textContent ?? '';
    expect(venta).toContain('Bs 940,00');
    expect(venta).toContain('Sube');
    expect(venta).toContain('+Bs 100,00');
    expect(venta).toContain('+11,11 %');
    const margen = tarjetas[1];
    expect(margen.textContent).toContain('+Bs 350,00');
    expect(margen.textContent).toContain('Baja');
    expect(margen.textContent).toContain('−Bs 50,00');
    expect(margen.querySelector('.dash-cambio')?.classList).toContain(
      'perdida',
    );
    const resultado = tarjetas[2];
    expect(resultado.querySelector('.dash-valor')?.classList).toContain(
      'perdida',
    );
    expect(resultado.textContent).toContain('Igual');
  });

  it('en el primer mes del negocio dice que no hay mes anterior', async () => {
    const f = crear({
      respuesta: of({ ...COMPLETO, meses: [COMPLETO.meses[0]] }),
    });
    await asentar(f);
    expect(el(f).querySelector('.dash-tarjetas')?.textContent).toContain(
      'Sin mes anterior para comparar.',
    );
  });

  it('con % nulo muestra solo la variación absoluta', async () => {
    const m = mes('2026-11', {
      variacion: {
        ventaNeta: { absoluta: '30.00', porcentaje: null },
        margenContribucion: { absoluta: '1.00', porcentaje: null },
        resultadoNegocio: { absoluta: '1.00', porcentaje: null },
      },
    });
    const f = crear({ respuesta: of({ ...COMPLETO, meses: [m] }) });
    await asentar(f);
    const t = el(f).querySelector('.dash-tarjeta')?.textContent ?? '';
    expect(t).toContain('+Bs 30,00');
    expect(t).not.toContain('%');
  });

  it('dibuja dos gráficos con las cifras como number solo en los datos y el tooltip con moneda', async () => {
    const f = crear({ query: { hasta: '2026-11' } });
    await asentar(f);
    expect(crearGrafico).toHaveBeenCalledTimes(2);
    const [ventas, margen] = configs();
    expect(ventas['type']).toBe('bar');
    expect(ventas['data'].datasets[0].data).toEqual([1000, 840, 940]);
    expect(margen['type']).toBe('line');
    expect(margen['data'].datasets[0].data).toEqual([400, 400, 350]);
    expect(margen['data'].datasets[1].data).toEqual([-200, -200, -250]);
    const tt = ventas['options'].plugins.tooltip.callbacks;
    expect(tt.title([{ dataIndex: 2 }])).toBe('nov 2026 · Vista preliminar');
    expect(tt.label({ dataIndex: 1 })).toBe('Venta neta: Bs 840,00');
    const tm = margen['options'].plugins.tooltip.callbacks;
    expect(
      tm.label({
        dataIndex: 2,
        datasetIndex: 1,
        dataset: { label: 'Resultado' },
      }),
    ).toBe('Resultado: −Bs 250,00');
    // Los ejes no muestran números.
    expect(ventas['options'].scales.y.ticks.display).toBeFalse();
  });

  it('el mes preliminar se dibuja con otro relleno', async () => {
    const f = crear({ query: { hasta: '2026-11' } });
    await asentar(f);
    const fondo = configs()[0]['data'].datasets[0].backgroundColor as string[];
    expect(fondo[2]).not.toBe(fondo[1]);
    expect(fondo[0]).toBe(fondo[1]);
  });

  it('registra el plugin de la marca de régimen con el mes del cambio, y no si nadie cambia', async () => {
    const f = crear({ query: { hasta: '2026-11' } });
    await asentar(f);
    for (const c of configs()) {
      expect(c['plugins'].length).toBe(1);
      expect(c['plugins'][0].id).toBe('marcaDeRegimen');
    }
    TestBed.resetTestingModule();
    const sinCambio: Dashboard = {
      ...COMPLETO,
      meses: COMPLETO.meses.map((m) => ({ ...m, cambioDeRegimen: false })),
    };
    const g = crear({ respuesta: of(sinCambio) });
    await asentar(g);
    for (const c of configs()) expect(c['plugins'].length).toBe(0);
  });

  it('los lienzos tienen rol de imagen con un resumen, y la tabla lleva las cifras y la marca', async () => {
    const f = crear({ query: { hasta: '2026-11' } });
    await asentar(f);
    const imgs = Array.from(
      el(f).querySelectorAll('.dash-grafico[role="img"]'),
    );
    expect(imgs.length).toBe(2);
    expect(imgs[0].getAttribute('aria-label')).toContain('oct 2026: Bs 840,00');
    const filas = Array.from(el(f).querySelectorAll('table tr.mat-mdc-row'));
    expect(filas.length).toBe(3);
    expect(filas[1].textContent).toContain('General');
    expect(filas[1].textContent).toContain('Cambió de régimen');
    expect(filas[2].textContent).toContain('Vista preliminar');
    expect(filas[2].textContent).toContain('−Bs 250,00');
  });

  it('muestra los avisos de los meses preliminares', async () => {
    const f = crear({ query: { hasta: '2026-11' } });
    await asentar(f);
    expect(el(f).querySelector('.dash-avisos')?.textContent).toContain(
      'El reparto manual por línea no suma 100.',
    );
  });

  it('sin costos: solo venta neta, un gráfico, sin columnas de costo y con la explicación', async () => {
    const f = crear({ respuesta: of(SIN_COSTOS) });
    await asentar(f);
    const t = el(f).textContent ?? '';
    expect(t).toContain('Su rol no ve costos ni márgenes');
    expect(t).not.toContain('Margen de contribución');
    expect(t).not.toContain('Resultado del negocio');
    expect(el(f).querySelectorAll('.dash-tarjeta').length).toBe(1);
    expect(crearGrafico).toHaveBeenCalledTimes(1);
    expect(configs()[0]['type']).toBe('bar');
    const cabeceras = Array.from(el(f).querySelectorAll('th')).map(
      (h) => h.textContent,
    );
    expect(cabeceras.some((h) => h?.includes('Margen'))).toBeFalse();
    expect(cabeceras.some((h) => h?.includes('Resultado'))).toBeFalse();
  });

  it('los enlaces por mes dependen del permiso', async () => {
    const f = crear({ query: { hasta: '2026-11' } });
    await asentar(f);
    const hrefs = Array.from(el(f).querySelectorAll('td a')).map((a) =>
      a.getAttribute('href'),
    );
    expect(
      hrefs.some(
        (h) =>
          h?.includes('/analisis/estado-resultados') &&
          h.includes('mes=2026-10'),
      ),
    ).toBeTrue();
    expect(hrefs.some((h) => h?.includes('/analisis/ranking'))).toBeTrue();
    TestBed.resetTestingModule();
    const g = crear({ permisos: ['dashboard'] });
    await asentar(g);
    expect(el(g).querySelectorAll('td a').length).toBe(0);
  });

  it('al cambiar los meses o el hasta vuelve a pedir y destruye los gráficos anteriores', async () => {
    const f = crear({ query: { hasta: '2026-11' } });
    await asentar(f);
    // Otra respuesta (el backend siempre devuelve un objeto nuevo).
    consultar.and.callFake(() => of({ ...COMPLETO }));
    interno(f).cambiarCantidad(12);
    await asentar(f);
    expect(consultar).toHaveBeenCalledWith('2026-11', 12);
    expect(destruir).toHaveBeenCalled();
    interno(f).cambiarHasta('2026-10');
    await asentar(f);
    expect(consultar).toHaveBeenCalledWith('2026-10', 12);
  });

  it('una respuesta vieja no pisa a la nueva', async () => {
    const vieja = new Subject<Dashboard>();
    const f = crear({ query: { hasta: '2026-11' }, respuesta: vieja });
    consultar.and.returnValue(of({ ...COMPLETO, meses: [COMPLETO.meses[2]] }));
    interno(f).cambiarCantidad(3);
    await asentar(f);
    vieja.next(COMPLETO);
    vieja.complete();
    await asentar(f);
    expect(el(f).querySelectorAll('table tr.mat-mdc-row').length).toBe(1);
  });

  it('destruye los gráficos con el componente', async () => {
    const f = crear({ query: { hasta: '2026-11' } });
    await asentar(f);
    destruir.calls.reset();
    f.destroy();
    expect(destruir).toHaveBeenCalledTimes(2);
  });

  it('un 400 se muestra con el texto del backend y no deja gráficos', async () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: { message: 'El mes es futuro' },
    });
    const f = crear({ respuesta: throwError(() => error) });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalledWith(
      error,
      'No se pudo cargar el dashboard',
    );
    expect(crearGrafico).not.toHaveBeenCalled();
    expect(el(f).querySelector('.dash-tarjetas')).toBeNull();
  });
});

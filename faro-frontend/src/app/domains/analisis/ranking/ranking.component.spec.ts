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
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { NegocioService } from '../../negocio/services/negocio.service';
import { Ranking } from '../models/analisis.model';
import { AnalisisService } from '../services/analisis.service';
import { RankingComponent } from './ranking.component';

const COMPLETO: Ranking = {
  mes: '2026-11',
  estado: 'CERRADO',
  avisos: [],
  limite: 5,
  productos: {
    gana: [
      {
        posicion: 1,
        idProducto: 2,
        codigo: 'AG',
        nombre: 'Agua',
        linea: 'Bebidas',
        ventaNeta: '500.00',
        margenContribucion: '200.00',
        gastoAsignado: '50.00',
        utilidadNeta: '150.00',
      },
    ],
    pierde: [
      {
        posicion: 1,
        idProducto: 1,
        codigo: 'L1',
        nombre: 'Leche',
        linea: 'Lácteos',
        ventaNeta: '588.00',
        margenContribucion: '70.00',
        gastoAsignado: '140.71',
        utilidadNeta: '-70.71',
      },
    ],
  },
  lineas: {
    gana: [
      {
        posicion: 1,
        idLinea: 5,
        nombre: 'Bebidas',
        ventaNeta: '900.00',
        margenContribucion: '300.00',
        gastoAsignado: '90.00',
        utilidadNeta: '210.00',
      },
    ],
    pierde: [],
  },
};

const SIN_COSTOS: Ranking = {
  ...COMPLETO,
  productos: {
    gana: COMPLETO.productos.gana.map((p) => ({
      posicion: p.posicion,
      idProducto: p.idProducto,
      codigo: p.codigo,
      nombre: p.nombre,
      linea: p.linea,
      ventaNeta: p.ventaNeta,
      gastoAsignado: p.gastoAsignado,
    })),
    pierde: [],
  },
  lineas: { gana: [], pierde: [] },
};

describe('RankingComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let consultar: jasmine.Spy;
  let obtenerNegocio: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    opts: {
      query?: Record<string, string>;
      permisos?: string[] | 'todos';
      respuesta?: unknown;
    } = {},
  ) {
    const permisos = opts.permisos ?? 'todos';
    consultar = jasmine
      .createSpy('ranking')
      .and.returnValue(opts.respuesta ?? of(COMPLETO));
    obtenerNegocio = jasmine
      .createSpy('obtener')
      .and.returnValue(of({ fechaInicio: '2026-06-01' }));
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
        { provide: AnalisisService, useValue: { ranking: consultar } },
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
    const f = TestBed.createComponent(RankingComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  interface Interno {
    cambiarMes(m: string): void;
    cambiarLimite(n: number): void;
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;
  const enlace = (f: ComponentFixture<unknown>, texto: string) =>
    Array.from(el(f).querySelectorAll('a')).find((a) =>
      a.textContent?.includes(texto),
    );

  it('pide el mes de la URL con el límite por defecto (5)', async () => {
    const f = crear({ query: { mes: '2026-11' } });
    await asentar(f);
    expect(consultar).toHaveBeenCalledWith('2026-11', 5);
    expect(obtenerNegocio).toHaveBeenCalled();
  });

  it('toma el límite de la URL solo si es uno de los ofrecidos', async () => {
    const f = crear({ query: { mes: '2026-11', limite: '10' } });
    await asentar(f);
    expect(consultar).toHaveBeenCalledWith('2026-11', 10);
    TestBed.resetTestingModule();
    const g = crear({ query: { mes: '2026-11', limite: '7' } });
    await asentar(g);
    expect(consultar.calls.mostRecent().args[1]).toBe(5);
  });

  it('muestra las cuatro listas con posición, nombre, signo y color', async () => {
    const f = crear({ query: { mes: '2026-11' } });
    await asentar(f);
    const t = el(f).textContent ?? '';
    expect(t).toContain('Los que más ganan');
    expect(t).toContain('Los que más pierden');
    expect(t).toContain('Las que más ganan');
    expect(t).toContain('Las que más pierden');
    expect(t).toContain('Agua');
    expect(t).toContain('AG · Bebidas');
    expect(t).toContain('Bebidas');
    const filas = Array.from(el(f).querySelectorAll('.ranking-fila'));
    const leche = filas.find((r) => r.textContent?.includes('Leche'))!;
    expect(leche.querySelector('.ranking-posicion')?.textContent).toContain(
      '1',
    );
    const util = Array.from(leche.querySelectorAll('dd')).find((d) =>
      d.textContent?.includes('70,71'),
    )!;
    expect(util.textContent).toContain('−Bs 70,71');
    expect(util.classList).toContain('perdida');
  });

  it('una lista vacía dice por qué', async () => {
    const f = crear({ query: { mes: '2026-11' } });
    await asentar(f);
    expect(el(f).textContent).toContain('Ninguna línea pierde este mes.');
  });

  it('sin costos no pinta margen ni utilidad y lo explica', async () => {
    const f = crear({ query: { mes: '2026-11' }, respuesta: of(SIN_COSTOS) });
    await asentar(f);
    const t = el(f).textContent ?? '';
    expect(t).toContain('Su rol no ve costos ni márgenes');
    expect(t).toContain('Agua');
    expect(t).not.toContain('Margen');
    expect(t).not.toContain('Utilidad neta');
    expect(t).toContain('Venta neta');
    expect(t).toContain('Gasto asignado');
  });

  it('una vista preliminar lo dice y muestra los avisos', async () => {
    const f = crear({
      respuesta: of({
        ...COMPLETO,
        estado: 'PRELIMINAR',
        avisos: ['El reparto manual por línea no suma 100.'],
      }),
    });
    await asentar(f);
    const t = el(f).textContent ?? '';
    expect(t).toContain('Vista preliminar.');
    expect(t).toContain('El reparto manual por línea no suma 100.');
    expect(enlace(f, 'Ir a Mi negocio')).toBeTruthy();
  });

  it('el enlace al estado de resultados lleva el mes y depende del permiso', async () => {
    const f = crear({ query: { mes: '2026-11' } });
    await asentar(f);
    expect(
      enlace(f, 'Ver el estado de resultados')?.getAttribute('href'),
    ).toContain('mes=2026-11');
    TestBed.resetTestingModule();
    const g = crear({ query: { mes: '2026-11' }, permisos: ['ranking'] });
    await asentar(g);
    expect(enlace(g, 'Ver el estado de resultados')).toBeFalsy();
  });

  it('al cambiar el mes o el límite vuelve a pedir', async () => {
    const f = crear({ query: { mes: '2026-11' } });
    await asentar(f);
    interno(f).cambiarMes('2026-10');
    await asentar(f);
    expect(consultar).toHaveBeenCalledWith('2026-10', 5);
    interno(f).cambiarLimite(20);
    await asentar(f);
    expect(consultar).toHaveBeenCalledWith('2026-10', 20);
  });

  it('un 400 se muestra con el texto del backend y no deja listas', async () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: { message: 'El mes es futuro' },
    });
    const f = crear({ respuesta: throwError(() => error) });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalledWith(
      error,
      'No se pudo cargar el ranking',
    );
    expect(el(f).querySelector('.ranking-lista')).toBeNull();
  });
});

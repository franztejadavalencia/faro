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
import { EstadoResultados, ProductoResultado } from '../models/analisis.model';
import { AnalisisService } from '../services/analisis.service';
import { EstadoResultadosComponent } from './estado-resultados.component';

const prod = (
  id: number,
  codigo: string,
  nombre: string,
  idLinea: number,
  linea: string,
  extra: Partial<ProductoResultado>,
): ProductoResultado => ({
  idProducto: id,
  codigo,
  nombre,
  idLinea,
  linea,
  unidades: '10.000',
  ventaNeta: '100.00',
  costoVenta: '60.00',
  perdidaInventario: '0.00',
  margenContribucion: '40.00',
  mcPorcentaje: '40.00',
  gastoAsignado: '10.00',
  utilidadNeta: '30.00',
  resultado: 'GANA',
  ...extra,
});

const COMPLETO: EstadoResultados = {
  mes: '2026-11',
  estado: 'CERRADO',
  criterio: 'PORCENTAJE_VENTAS',
  avisos: [],
  productos: [
    prod(1, 'L1', 'Leche', 1, 'Lácteos', {
      unidades: '588.000',
      ventaNeta: '588.00',
      margenContribucion: '70.00',
      utilidadNeta: '-70.71',
      resultado: 'PIERDE',
    }),
    prod(2, 'P1', 'Pan', 2, 'Panadería', {
      ventaNeta: '90.00',
      utilidadNeta: '40.00',
    }),
    prod(3, 'A1', 'Azúcar', 3, 'Abarrotes', {
      ventaNeta: '300.00',
      margenContribucion: '-229.00',
      utilidadNeta: '-250.00',
      resultado: 'PIERDE',
    }),
  ],
  lineas: [
    {
      idLinea: 1,
      nombre: 'Lácteos',
      cantidadProductos: 1,
      unidades: '588.000',
      ventaNeta: '588.00',
      costoVenta: '518.00',
      perdidaInventario: '0.00',
      margenContribucion: '70.00',
      mcPorcentaje: '11.90',
      gastoAsignado: '140.71',
      utilidadNeta: '-70.71',
      resultado: 'PIERDE',
    },
  ],
  totales: {
    unidades: '608.000',
    ventaNeta: '978.00',
    costoVenta: '600.00',
    perdidaInventario: '0.00',
    margenContribucion: '378.00',
    mcPorcentaje: '38.65',
    gastoAsignado: '300.00',
    gastoTotal: '300.00',
    gastoSinAsignar: '0.00',
    utilidadNeta: '78.00',
    resultadoNegocio: '78.00',
    resultado: 'GANA',
  },
};

/** Lo que llega sin `ver_costos`: sin costo, pérdida, margen, utilidad ni resultado del negocio. */
const quitarCostos = <T extends object>(o: T): T => {
  const c = { ...o } as Record<string, unknown>;
  for (const k of [
    'costoVenta',
    'perdidaInventario',
    'margenContribucion',
    'mcPorcentaje',
    'utilidadNeta',
    'resultadoNegocio',
  ]) {
    delete c[k];
  }
  return c as T;
};
const SIN_COSTOS: EstadoResultados = {
  ...COMPLETO,
  productos: COMPLETO.productos.map(quitarCostos),
  lineas: COMPLETO.lineas.map(quitarCostos),
  totales: quitarCostos(COMPLETO.totales),
};

describe('EstadoResultadosComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let consultar: jasmine.Spy;
  let obtenerNegocio: jasmine.Spy;
  let navegar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    opts: {
      query?: Record<string, string>;
      permisos?: string[] | 'todos';
      cerrar?: boolean;
      respuesta?: unknown;
    } = {},
  ) {
    const permisos = opts.permisos ?? 'todos';
    consultar = jasmine
      .createSpy('estadoResultados')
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
        {
          provide: AnalisisService,
          useValue: { estadoResultados: consultar },
        },
        { provide: NegocioService, useValue: { obtener: obtenerNegocio } },
        {
          provide: SessionService,
          useValue: {
            puedeVer: (m: string) =>
              permisos === 'todos' || permisos.includes(m),
            tieneOpcionModuloSistema: () => opts.cerrar ?? true,
          },
        },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(EstadoResultadosComponent);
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
    buscar(t: string): void;
    idLinea: { set(v: number | null): void };
    orden: { set(v: string): void };
    pestana: { set(v: number): void };
    ordenes(): string[];
    filasProductos(): ProductoResultado[];
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;
  const enlace = (f: ComponentFixture<unknown>, texto: string) =>
    Array.from(el(f).querySelectorAll('a')).find((a) =>
      a.textContent?.includes(texto),
    );

  it('sin mes en la URL pide el mes en curso y deja el mes en la URL', async () => {
    const f = crear();
    await asentar(f);
    expect(consultar).toHaveBeenCalledTimes(1);
    expect(consultar.calls.mostRecent().args[0]).toMatch(/^\d{4}-\d{2}$/);
    expect(navegar).toHaveBeenCalled();
  });

  it('toma el mes de la URL y pide el inicio del negocio solo con negocio.ver', async () => {
    const f = crear({ query: { mes: '2026-11' } });
    await asentar(f);
    expect(consultar).toHaveBeenCalledWith('2026-11');
    expect(obtenerNegocio).toHaveBeenCalled();
    TestBed.resetTestingModule();
    const g = crear({
      query: { mes: '2026-11' },
      permisos: ['estado_resultados'],
    });
    await asentar(g);
    expect(obtenerNegocio).not.toHaveBeenCalled();
  });

  it('un mes cerrado dice que es su foto y ofrece el cuadre y el ranking', async () => {
    const f = crear({ query: { mes: '2026-11' } });
    await asentar(f);
    const t = el(f).textContent ?? '';
    expect(t).toContain('Cerrado.');
    expect(t).toContain('no cambia');
    expect(t).toContain('Según las ventas');
    expect(enlace(f, 'Ver el cuadre del mes')).toBeTruthy();
    expect(enlace(f, 'Ver el ranking')).toBeTruthy();
    expect(enlace(f, 'Ir a Cierre mensual')).toBeFalsy();
  });

  it('una vista preliminar lo dice, muestra los avisos y ofrece cerrar y Mi negocio', async () => {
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
    expect(enlace(f, 'Ir a Cierre mensual')).toBeTruthy();
    expect(enlace(f, 'Ir a Mi negocio')).toBeTruthy();
    expect(enlace(f, 'Ver el cuadre del mes')).toBeFalsy();
  });

  it('los enlaces dependen del permiso', async () => {
    const f = crear({
      permisos: ['estado_resultados'],
      respuesta: of({
        ...COMPLETO,
        estado: 'PRELIMINAR',
        avisos: ['El reparto manual por línea no suma 100.'],
      }),
    });
    await asentar(f);
    expect(enlace(f, 'Ver el ranking')).toBeFalsy();
    expect(enlace(f, 'Ir a Mi negocio')).toBeFalsy();
    expect(enlace(f, 'Ir a Cierre mensual')).toBeFalsy();
  });

  it('con costos muestra los totales con signo y color', async () => {
    const f = crear({ query: { mes: '2026-11' } });
    await asentar(f);
    const t = el(f).textContent ?? '';
    expect(t).toContain('Margen de contribución');
    expect(t).toContain('Resultado del negocio');
    expect(t).not.toContain('Su rol no ve costos');
    const dd = Array.from(el(f).querySelectorAll('.estado-totales dd')).find(
      (d) => d.textContent?.includes('+Bs 378,00'),
    )!;
    expect(dd.classList).toContain('ganancia');
  });

  it('sin costos no pinta lo que no llega, lo explica y conserva Gana o Pierde', async () => {
    const f = crear({ query: { mes: '2026-11' }, respuesta: of(SIN_COSTOS) });
    await asentar(f);
    const t = el(f).textContent ?? '';
    expect(t).toContain('Su rol no ve costos ni márgenes');
    expect(t).not.toContain('Margen de contribución');
    expect(t).not.toContain('Costo de venta');
    expect(t).not.toContain('Resultado del negocio');
    expect(t).not.toContain('Utilidad neta');
    expect(t).toContain('Gasto sin asignar');
    expect(t).toContain('Pierde');
    expect(interno(f).ordenes()).toEqual(['VENTA', 'NOMBRE']);
  });

  it('por línea muestra la fila con su resultado en texto', async () => {
    const f = crear({ query: { mes: '2026-11' } });
    await asentar(f);
    const fila = el(f).querySelector(
      'table[aria-label="Resultado por línea"] tr.mat-mdc-row',
    )!;
    expect(fila.textContent).toContain('Lácteos');
    expect(fila.textContent).toContain('588');
    expect(fila.textContent).toContain('−Bs 70,71');
    expect(fila.textContent).toContain('Pierde');
  });

  describe('por producto', () => {
    const nombres = (f: ComponentFixture<unknown>) =>
      interno(f)
        .filasProductos()
        .map((p) => p.nombre);

    it('empieza por la mayor venta y se ordena por utilidad, de menor a mayor', async () => {
      const f = crear({ query: { mes: '2026-11' } });
      await asentar(f);
      expect(nombres(f)).toEqual(['Leche', 'Azúcar', 'Pan']);
      interno(f).orden.set('UTILIDAD_MENOR');
      expect(nombres(f)).toEqual(['Azúcar', 'Leche', 'Pan']);
      interno(f).orden.set('NOMBRE');
      expect(nombres(f)).toEqual(['Azúcar', 'Leche', 'Pan']);
    });

    it('busca por nombre sin tildes y filtra por línea', async () => {
      const f = crear({ query: { mes: '2026-11' } });
      await asentar(f);
      interno(f).buscar('azucar');
      expect(nombres(f)).toEqual(['Azúcar']);
      interno(f).buscar('');
      interno(f).idLinea.set(2);
      expect(nombres(f)).toEqual(['Pan']);
    });

    it('sin costos, un orden por utilidad pedido antes vuelve a la venta neta', async () => {
      const f = crear({ query: { mes: '2026-11' }, respuesta: of(SIN_COSTOS) });
      await asentar(f);
      interno(f).orden.set('UTILIDAD_MENOR');
      expect(nombres(f)).toEqual(['Leche', 'Azúcar', 'Pan']);
    });

    it('la tabla dice cuando nada coincide', async () => {
      const f = crear({ query: { mes: '2026-11' } });
      await asentar(f);
      interno(f).pestana.set(1);
      f.detectChanges();
      await asentar(f);
      interno(f).buscar('zzz');
      f.detectChanges();
      expect(el(f).textContent).toContain(
        'Ningún producto coincide con la búsqueda.',
      );
    });
  });

  it('al cambiar de mes pide el nuevo y limpia los filtros', async () => {
    const f = crear({ query: { mes: '2026-11' } });
    await asentar(f);
    interno(f).buscar('pan');
    interno(f).idLinea.set(2);
    interno(f).cambiarMes('2026-10');
    await asentar(f);
    expect(consultar).toHaveBeenCalledWith('2026-10');
    expect(interno(f).filasProductos().length).toBe(3);
  });

  it('un 400 se muestra con el texto del backend y no deja datos', async () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: { message: 'El mes es anterior al inicio del negocio' },
    });
    const f = crear({ respuesta: throwError(() => error) });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalledWith(
      error,
      'No se pudo cargar el estado de resultados',
    );
    expect(el(f).querySelector('.estado-totales')).toBeNull();
  });
});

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
import { mesActualEnLaPaz } from '@shared/utils/mes.util';
import { NegocioService } from '../../negocio/services/negocio.service';
import { AsientoDelDiario, Diario } from '../models/contabilidad.model';
import { ContabilidadService } from '../services/contabilidad.service';
import { DiarioComponent } from './diario.component';

const hoy = mesActualEnLaPaz();
const MES_ACTUAL = `${hoy.anio}-${String(hoy.mes).padStart(2, '0')}`;

const VENTA: AsientoDelDiario = {
  idAsiento: 10,
  numero: 4,
  fecha: '2026-12-02',
  glosa: 'Venta N° 8',
  tipo: 'AUTOMATICO',
  documento: { tipo: 'VENTA', id: 31, numero: 8 },
  asientoRevertido: null,
  lineas: [
    {
      cuenta: { idCuenta: 1, codigo: '1.1.1.01', nombre: 'Caja' },
      producto: null,
      debe: '40.00',
      haber: '0.00',
    },
    {
      cuenta: {
        idCuenta: 3,
        codigo: '4.1.1.01',
        nombre: 'Ventas de mercaderías',
      },
      producto: { idProducto: 7, codigo: 'L1', nombre: 'Leche' },
      debe: '0.00',
      haber: '40.00',
    },
  ],
};
const REVERSION: AsientoDelDiario = {
  ...VENTA,
  idAsiento: 11,
  numero: 5,
  glosa: 'Reversión de la venta N° 8',
  tipo: 'REVERSION',
  asientoRevertido: { idAsiento: 10, numero: 4 },
};

describe('DiarioComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let diario: jasmine.Spy;
  let obtenerNegocio: jasmine.Spy;
  let navegar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    opts: {
      query?: Record<string, string>;
      permisos?: string[] | 'todos';
      total?: number;
      items?: AsientoDelDiario[];
      respuesta?: unknown;
    } = {},
  ) {
    const { total = 2, items = [VENTA, REVERSION] } = opts;
    const permisos = opts.permisos ?? 'todos';
    diario = jasmine.createSpy('diario').and.callFake(
      (f) =>
        opts.respuesta ??
        of({
          mes: f.mes,
          items,
          total,
          pagina: f.pagina,
          tamano: 50,
          resumen: {
            cantidadAsientos: total,
            totalDebe: '80.00',
            totalHaber: '80.00',
          },
        } as Diario),
    );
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
        { provide: ContabilidadService, useValue: { diario } },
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
    navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(DiarioComponent);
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
    cambiarTipo(t: string | null): void;
    cambiarPagina(e: { pageIndex: number }): void;
    irAlFinal(): void;
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;
  const botonFinal = (f: ComponentFixture<unknown>) =>
    Array.from(el(f).querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Ir a lo más reciente'),
    );

  it('al abrir pide el mes en curso en La Paz, página 1, de 50 en 50, y lo pone en la URL', async () => {
    const f = crear();
    await asentar(f);
    const filtro = diario.calls.mostRecent().args[0];
    expect(filtro.mes).toBe(MES_ACTUAL);
    expect(filtro.tipo).toBeUndefined();
    expect(filtro.pagina).toBe(1);
    expect(filtro.tamano).toBe(50);
    const q = navegar.calls.mostRecent().args[1].queryParams;
    expect(q).toEqual({ mes: MES_ACTUAL, tipo: null, pagina: null });
  });

  it('lee el mes, el tipo y la página de la URL', async () => {
    const f = crear({
      query: { mes: '2026-11', tipo: 'REVERSION', pagina: '3' },
    });
    await asentar(f);
    expect(diario.calls.mostRecent().args[0]).toEqual({
      mes: '2026-11',
      tipo: 'REVERSION',
      pagina: 3,
      tamano: 50,
    });
  });

  it('ignora un mes, un tipo o una página inválidos de la URL', async () => {
    const f = crear({ query: { mes: 'x', tipo: 'OTRO', pagina: '-2' } });
    await asentar(f);
    const filtro = diario.calls.mostRecent().args[0];
    expect(filtro.mes).toBe(MES_ACTUAL);
    expect(filtro.tipo).toBeUndefined();
    expect(filtro.pagina).toBe(1);
  });

  it('muestra el resumen y cada asiento con su glosa, cuenta, producto, debe y haber', async () => {
    const f = crear();
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(el(f).querySelector('.diario-resumen')?.textContent).toContain(
      'Total debe',
    );
    expect(el(f).querySelector('.diario-resumen')?.textContent).toContain(
      'Bs 80,00',
    );
    expect(texto).toContain('Venta N° 8');
    expect(texto).toContain('1.1.1.01 · Caja');
    expect(texto).toContain('L1 · Leche');
    expect(el(f).querySelectorAll('article.asiento').length).toBe(2);
    const celdas = Array.from(
      el(f).querySelectorAll('article.asiento')[0].querySelectorAll('tbody tr'),
    ).map((tr) =>
      Array.from(tr.querySelectorAll('td')).map((td) => td.textContent?.trim()),
    );
    // Lo que es cero no se escribe.
    expect(celdas[0][2]).toBe('Bs 40,00');
    expect(celdas[0][3]).toBe('');
    expect(celdas[1][2]).toBe('');
    expect(celdas[1][3]).toBe('Bs 40,00');
  });

  it('una reversión lleva ícono y texto, y dice qué asiento revierte', async () => {
    const f = crear();
    await asentar(f);
    const reversion = el(f).querySelector('.asiento-reversion');
    expect(reversion?.textContent).toContain('Reversión');
    expect(reversion?.querySelector('mat-icon')).not.toBeNull();
    expect(el(f).querySelector('.asiento-revierte')?.textContent).toContain(
      'Revierte el asiento 4',
    );
  });

  it('el documento se enlaza solo si el rol puede ver su módulo', async () => {
    const con = crear();
    await asentar(con);
    const enlace = Array.from(el(con).querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Venta 8'),
    );
    expect(enlace?.getAttribute('href')).toBe('/ventas/31');
    TestBed.resetTestingModule();
    const sin = crear({ permisos: ['libro_diario'] });
    await asentar(sin);
    expect(el(sin).textContent).toContain('Venta 8');
    expect(
      Array.from(el(sin).querySelectorAll('a')).some((a) =>
        a.textContent?.includes('Venta 8'),
      ),
    ).toBeFalse();
  });

  it('la cuenta enlaza al mayor solo con libro_mayor.ver', async () => {
    const con = crear();
    await asentar(con);
    const enlace = Array.from(el(con).querySelectorAll('a')).find((a) =>
      a.textContent?.includes('1.1.1.01'),
    );
    expect(enlace?.getAttribute('href')).toBe('/contabilidad/mayor?idCuenta=1');
    TestBed.resetTestingModule();
    const sin = crear({ permisos: ['libro_diario'] });
    await asentar(sin);
    expect(el(sin).textContent).toContain('1.1.1.01 · Caja');
    expect(
      Array.from(el(sin).querySelectorAll('a')).some((a) =>
        a.textContent?.includes('1.1.1.01'),
      ),
    ).toBeFalse();
  });

  it('filtrar por tipo o cambiar de mes vuelve a la página 1', async () => {
    const f = crear({ query: { pagina: '3' } });
    await asentar(f);
    interno(f).cambiarTipo('REVERSION');
    await asentar(f);
    let filtro = diario.calls.mostRecent().args[0];
    expect(filtro.tipo).toBe('REVERSION');
    expect(filtro.pagina).toBe(1);
    interno(f).cambiarPagina({ pageIndex: 2 });
    interno(f).cambiarMes('2026-10');
    await asentar(f);
    filtro = diario.calls.mostRecent().args[0];
    expect(filtro.mes).toBe('2026-10');
    expect(filtro.pagina).toBe(1);
  });

  describe('«Ir a lo más reciente»', () => {
    it('con varias páginas lleva a la última, calculada con el total ya conocido, y la pone en la URL', async () => {
      const f = crear({ total: 230 });
      await asentar(f);
      expect(botonFinal(f)).toBeDefined();
      const consultas = diario.calls.count();
      interno(f).irAlFinal();
      await asentar(f);
      // Una sola consulta más: la de la página 5 (230 asientos en páginas de 50).
      expect(diario.calls.count()).toBe(consultas + 1);
      expect(diario.calls.mostRecent().args[0].pagina).toBe(5);
      expect(navegar.calls.mostRecent().args[1].queryParams.pagina).toBe(5);
    });

    it('al estar en la última página el botón ya no aparece', async () => {
      const f = crear({ total: 230 });
      await asentar(f);
      interno(f).irAlFinal();
      await asentar(f);
      expect(botonFinal(f)).toBeUndefined();
    });

    it('con una sola página no aparece', async () => {
      const f = crear({ total: 50 });
      await asentar(f);
      expect(botonFinal(f)).toBeUndefined();
    });

    it('el clic en el botón hace lo mismo', async () => {
      const f = crear({ total: 120 });
      await asentar(f);
      botonFinal(f)!.click();
      await asentar(f);
      expect(diario.calls.mostRecent().args[0].pagina).toBe(3);
    });
  });

  it('con negocio.ver pide el negocio para el piso del selector; sin él no pide nada', async () => {
    const f = crear();
    await asentar(f);
    expect(obtenerNegocio).toHaveBeenCalled();
    TestBed.resetTestingModule();
    const sin = crear({ permisos: ['libro_diario'] });
    await asentar(sin);
    expect(obtenerNegocio).not.toHaveBeenCalled();
    expect(aviso.errorApi).not.toHaveBeenCalled();
  });

  it('un 400 de mes se avisa con el texto del backend y no deja asientos viejos', async () => {
    const f = crear({
      respuesta: throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { message: 'El mes es anterior al inicio del negocio.' },
          }),
      ),
    });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(el(f).querySelectorAll('article.asiento').length).toBe(0);
  });

  it('un mes sin asientos lo dice', async () => {
    const f = crear({ items: [], total: 0 });
    await asentar(f);
    expect(el(f).textContent).toContain('No hay asientos en este mes');
  });
});

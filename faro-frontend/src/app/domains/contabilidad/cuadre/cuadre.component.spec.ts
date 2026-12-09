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
import { Cuadre } from '../models/contabilidad.model';
import { CuadreService } from '../services/cuadre.service';
import { CuadreComponent } from './cuadre.component';

const hoy = mesActualEnLaPaz();
const MES_ACTUAL = `${hoy.anio}-${String(hoy.mes).padStart(2, '0')}`;

const LECHE = { idProducto: 7, codigo: 'L1', nombre: 'Leche' };
const AZUCAR = { idProducto: 8, codigo: 'A1', nombre: 'Azúcar' };

const CUADRA: Cuadre = {
  mes: '2026-11',
  desde: '2026-11-01',
  hasta: '2026-11-30',
  cuadra: true,
  igualdades: {
    inventario: {
      auxiliares: '5803.49',
      cuenta: '5803.49',
      kardex: '5803.49',
      diferencias: [],
      cuadra: true,
    },
    ventas: { auxiliares: '9000.00', cuenta: '9000.00', cuadra: true },
    resultado: {
      utilidadProductos: '1200.50',
      resultadoContable: '1200.50',
      cuadra: true,
    },
  },
  porProducto: [
    {
      producto: LECHE,
      ventas: '588.00',
      it: '17.64',
      ventaNeta: '570.36',
      costoVenta: '400.00',
      perdidas: '0.00',
      sobrantes: '0.00',
      perdidaInventario: '0.00',
      margenContribucion: '170.36',
    },
    {
      producto: AZUCAR,
      ventas: '300.00',
      it: '9.00',
      ventaNeta: '291.00',
      costoVenta: '520.00',
      perdidas: '0.00',
      sobrantes: '0.00',
      perdidaInventario: '0.00',
      margenContribucion: '-229.00',
    },
  ],
  gastos: '3600.00',
  resultadoContable: '1200.50',
};
const NO_CUADRA: Cuadre = {
  ...CUADRA,
  cuadra: false,
  igualdades: {
    ...CUADRA.igualdades,
    inventario: {
      auxiliares: '5803.49',
      cuenta: '5803.49',
      kardex: '5800.00',
      diferencias: [
        {
          producto: LECHE,
          contable: '100.00',
          kardex: '96.51',
          diferencia: '3.49',
        },
        {
          producto: null,
          contable: '0.00',
          kardex: '-2.00',
          diferencia: '2.00',
        },
      ],
      cuadra: false,
    },
    resultado: {
      utilidadProductos: '-50.00',
      resultadoContable: '10.00',
      cuadra: false,
    },
  },
};

describe('CuadreComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let consultar: jasmine.Spy;
  let obtenerNegocio: jasmine.Spy;
  let navegar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    opts: {
      query?: Record<string, string>;
      verNegocio?: boolean;
      respuesta?: unknown;
    } = {},
  ) {
    const { verNegocio = true } = opts;
    consultar = jasmine
      .createSpy('consultar')
      .and.returnValue(opts.respuesta ?? of(CUADRA));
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
        { provide: CuadreService, useValue: { consultar } },
        { provide: NegocioService, useValue: { obtener: obtenerNegocio } },
        { provide: SessionService, useValue: { puedeVer: () => verNegocio } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(CuadreComponent);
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
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;

  it('al abrir pide el mes en curso en La Paz y lo pone en la URL', async () => {
    const f = crear();
    await asentar(f);
    expect(consultar).toHaveBeenCalledWith(MES_ACTUAL);
    expect(navegar.calls.mostRecent().args[1].queryParams).toEqual({
      mes: MES_ACTUAL,
    });
  });

  it('lee el mes de la URL; uno inválido se ignora', async () => {
    const f = crear({ query: { mes: '2026-11' } });
    await asentar(f);
    expect(consultar).toHaveBeenCalledWith('2026-11');
    TestBed.resetTestingModule();
    const g = crear({ query: { mes: 'nov' } });
    await asentar(g);
    expect(consultar).toHaveBeenCalledWith(MES_ACTUAL);
  });

  it('cuando cuadra, el veredicto lleva ícono y texto', async () => {
    const f = crear();
    await asentar(f);
    const veredicto = el(f).querySelector('.cuadre-veredicto')!;
    expect(veredicto.textContent).toContain('Cuadra');
    expect(veredicto.textContent).not.toContain('No cuadra');
    expect(veredicto.querySelector('mat-icon')?.textContent).toContain(
      'check_circle',
    );
    expect(veredicto.classList).not.toContain('cuadre-no');
  });

  it('muestra las tres igualdades con sus cifras', async () => {
    const f = crear();
    await asentar(f);
    const texto = el(f).textContent ?? '';
    const tarjetas = el(f).querySelectorAll('article.igualdad');
    expect(tarjetas.length).toBe(3);
    expect(tarjetas[0].textContent).toContain('Inventario');
    expect(tarjetas[0].textContent).toContain('Cuenta Inventario');
    expect(tarjetas[0].textContent).toContain('Stock valorado (kardex)');
    expect(texto).toContain('Bs 5.803,49');
    expect(tarjetas[1].textContent).toContain('Cuenta Ventas');
    expect(texto).toContain('Bs 9.000,00');
    expect(tarjetas[2].textContent).toContain('Utilidad de los productos');
    expect(texto).toContain('+Bs 1.200,50');
    for (const t of Array.from(tarjetas)) {
      expect(t.querySelector('.igualdad-estado')?.textContent).toContain(
        'Cuadra',
      );
    }
    // Cuando todo cuadra no hay tabla de diferencias.
    expect(el(f).textContent).not.toContain('Productos con diferencia');
  });

  it('cuando no cuadra lo dice con ícono y texto, marca la igualdad que falla y lista las diferencias de inventario', async () => {
    const f = crear({ respuesta: of(NO_CUADRA) });
    await asentar(f);
    const veredicto = el(f).querySelector('.cuadre-veredicto')!;
    expect(veredicto.textContent).toContain('No cuadra');
    expect(veredicto.querySelector('mat-icon')?.textContent).toContain(
      'warning',
    );
    expect(veredicto.classList).toContain('cuadre-no');
    const estados = Array.from(
      el(f).querySelectorAll('article.igualdad .igualdad-estado'),
    ).map((e) => e.textContent?.trim());
    expect(estados[0]).toContain('No cuadra');
    expect(estados[1]).toContain('Cuadra');
    expect(estados[2]).toContain('No cuadra');
    expect(el(f).textContent).toContain('Productos con diferencia');
    const filas = Array.from(
      el(f).querySelectorAll('table[aria-label^="Diferencias"] tbody tr'),
    ).map((tr) =>
      Array.from(tr.querySelectorAll('td')).map((td) => td.textContent?.trim()),
    );
    expect(filas[0][0]).toBe('L1 · Leche');
    expect(filas[0][3]).toBe('+Bs 3,49');
    expect(filas[1][0]).toBe('Sin producto');
  });

  it('la utilidad y el resultado van con signo y color: ganancia en púrpura, pérdida en naranja', async () => {
    const f = crear({ respuesta: of(NO_CUADRA) });
    await asentar(f);
    const resultado = el(f).querySelectorAll('article.igualdad')[2];
    const valores = resultado.querySelectorAll('dd');
    expect(valores[0].textContent).toContain('−Bs 50,00');
    expect(valores[0].classList).toContain('perdida');
    expect(valores[1].textContent).toContain('+Bs 10,00');
    expect(valores[1].classList).toContain('ganancia');
  });

  it('G, el resultado del mes y los valores por producto van en un panel cerrado por defecto', async () => {
    const f = crear();
    await asentar(f);
    const panel = el(f).querySelector('mat-expansion-panel')!;
    expect(panel.classList).not.toContain('mat-expanded');
    const cabecera = panel.querySelector('mat-expansion-panel-header')!;
    expect(cabecera.textContent).toContain(
      'Gastos, resultado y valores por producto',
    );
    expect(cabecera.getAttribute('aria-expanded')).toBe('false');
    (cabecera as HTMLElement).click();
    f.detectChanges();
    expect(panel.classList).toContain('mat-expanded');
    const texto = panel.textContent ?? '';
    expect(texto).toContain('Gastos de operación del mes (G)');
    expect(texto).toContain('Bs 3.600,00');
    expect(texto).toContain('Resultado contable del mes');
  });

  it('la tabla por producto trae el margen con signo y color', async () => {
    const f = crear();
    await asentar(f);
    (el(f).querySelector('mat-expansion-panel-header') as HTMLElement).click();
    f.detectChanges();
    const filas = Array.from(
      el(f).querySelectorAll('table[aria-label^="Valores del mes"] tbody tr'),
    );
    expect(filas.length).toBe(2);
    const margen = (fila: Element) =>
      Array.from(fila.querySelectorAll('td')).pop()!;
    expect(margen(filas[0]).textContent?.trim()).toBe('+Bs 170,36');
    expect(margen(filas[0]).classList).toContain('ganancia');
    expect(margen(filas[1]).textContent?.trim()).toBe('−Bs 229,00');
    expect(margen(filas[1]).classList).toContain('perdida');
  });

  it('un mes sin productos con movimientos lo dice dentro del panel', async () => {
    const f = crear({ respuesta: of({ ...CUADRA, porProducto: [] }) });
    await asentar(f);
    expect(el(f).textContent).toContain(
      'Ningún producto tuvo movimientos este mes',
    );
  });

  it('cambiar de mes consulta y lo pone en la URL', async () => {
    const f = crear();
    await asentar(f);
    interno(f).cambiarMes('2026-10');
    await asentar(f);
    expect(consultar).toHaveBeenCalledWith('2026-10');
    expect(navegar.calls.mostRecent().args[1].queryParams).toEqual({
      mes: '2026-10',
    });
  });

  it('con negocio.ver pide el negocio para el piso del selector; sin él no pide nada', async () => {
    const f = crear();
    await asentar(f);
    expect(obtenerNegocio).toHaveBeenCalled();
    TestBed.resetTestingModule();
    const sin = crear({ verNegocio: false });
    await asentar(sin);
    expect(obtenerNegocio).not.toHaveBeenCalled();
    expect(aviso.errorApi).not.toHaveBeenCalled();
  });

  it('un 400 de mes se avisa con el texto del backend y no deja un cuadre viejo', async () => {
    const f = crear({
      respuesta: throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { message: 'El mes es posterior al actual.' },
          }),
      ),
    });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(el(f).querySelector('.cuadre-veredicto')).toBeNull();
  });
});

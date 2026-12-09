import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import localeEs from '@angular/common/locales/es';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import { By } from '@angular/platform-browser';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { es } from 'date-fns/locale';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { BuscadorProductoComponent } from '@shared/components/buscador-producto/buscador-producto.component';
import { hoyEnNegocio } from '@shared/utils/fecha-negocio.util';
import { Producto } from '../../catalogo/models/producto.model';
import { ProductoService } from '../../catalogo/services/producto.service';
import { CuentaDelPlan, Mayor } from '../models/contabilidad.model';
import { ContabilidadService } from '../services/contabilidad.service';
import { MayorComponent } from './mayor.component';

const INVENTARIO: CuentaDelPlan = {
  idCuenta: 2,
  codigo: '1.1.4.01',
  nombre: 'Inventario de mercaderías',
  tipo: 'ACTIVO',
  naturaleza: 'DEUDORA',
  usaAuxiliarProducto: true,
  idCuentaPadre: null,
  esAgrupadora: false,
};
const CAJA: CuentaDelPlan = {
  ...INVENTARIO,
  idCuenta: 1,
  codigo: '1.1.1.01',
  nombre: 'Caja',
  usaAuxiliarProducto: false,
};
const AGRUPADORA: CuentaDelPlan = {
  ...CAJA,
  idCuenta: 10,
  codigo: '5.2.1',
  nombre: 'Gastos de operación',
  esAgrupadora: true,
};
const LECHE: Producto = {
  idProducto: 7,
  codigo: 'L1',
  nombre: 'Leche',
  unidad: 'LITRO',
  precioVenta: '8.50',
  stockMinimo: '2.000',
  activo: true,
  linea: { idLinea: 1, nombre: 'Lácteos', activa: true },
  stock: '12.500',
};

function mayorDe(cuenta: CuentaDelPlan, extra: Partial<Mayor> = {}): Mayor {
  return {
    cuenta,
    producto: null,
    desde: '2026-12-01',
    hasta: '2026-12-09',
    saldoAnterior: '100.00',
    items: [
      {
        idAsientoDetalle: 1,
        idAsiento: 10,
        numero: 4,
        fecha: '2026-12-02',
        glosa: 'Compra N° 12',
        documento: { tipo: 'COMPRA', id: 4, numero: 12 },
        producto: { idProducto: 7, codigo: 'L1', nombre: 'Leche' },
        debe: '50.00',
        haber: '0.00',
        saldo: '150.00',
      },
      {
        idAsientoDetalle: 2,
        idAsiento: 11,
        numero: 5,
        fecha: '2026-12-03',
        glosa: 'Venta N° 8',
        documento: { tipo: 'VENTA', id: 31, numero: 8 },
        producto: null,
        debe: '0.00',
        haber: '20.00',
        saldo: '130.00',
      },
    ],
    total: 2,
    pagina: 1,
    tamano: 50,
    totales: { debe: '50.00', haber: '20.00', saldoFinal: '130.00' },
    ...extra,
  };
}

describe('MayorComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let mayor: jasmine.Spy;
  let planCuentas: jasmine.Spy;
  let navegar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    opts: {
      query?: Record<string, string>;
      permisos?: string[] | 'todos';
      respuesta?: (f: { idCuenta: number }) => unknown;
    } = {},
  ) {
    const permisos = opts.permisos ?? 'todos';
    mayor = jasmine
      .createSpy('mayor')
      .and.callFake((f: { idCuenta: number }) =>
        opts.respuesta
          ? opts.respuesta(f)
          : of(mayorDe(f.idCuenta === 1 ? CAJA : INVENTARIO)),
      );
    planCuentas = jasmine
      .createSpy('planCuentas')
      .and.returnValue(of([CAJA, INVENTARIO, AGRUPADORA]));
    aviso = jasmine.createSpyObj('AvisoService', ['errorApi']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideDateFnsAdapter(),
        { provide: MAT_DATE_LOCALE, useValue: es },
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(opts.query ?? {}) },
          },
        },
        { provide: ContabilidadService, useValue: { mayor, planCuentas } },
        {
          provide: ProductoService,
          useValue: { listar: () => of({ items: [LECHE] }) },
        },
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
    const f = TestBed.createComponent(MayorComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  interface Interno {
    form: MayorComponent['form'];
    cambiarCuenta(id: number | null): void;
    elegirProducto(p: Producto | null): void;
    buscar(): void;
    esteMes(): void;
    esteAnio(): void;
    cambiarPagina(e: { pageIndex: number }): void;
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;

  describe('sin cuenta', () => {
    it('con plan_cuentas.ver pide el plan, pide elegir una cuenta y no consulta el mayor', async () => {
      const f = crear();
      await asentar(f);
      expect(planCuentas).toHaveBeenCalled();
      expect(mayor).not.toHaveBeenCalled();
      expect(el(f).textContent).toContain('Elija una cuenta');
    });

    it('sin plan_cuentas.ver no pide el plan, no muestra el selector y explica cómo llegar a una cuenta', async () => {
      const f = crear({ permisos: ['libro_mayor'] });
      await asentar(f);
      expect(planCuentas).not.toHaveBeenCalled();
      expect(el(f).querySelector('mat-select')).toBeNull();
      expect(el(f).textContent).toContain('no puede ver el plan de cuentas');
      const enlace = Array.from(el(f).querySelectorAll('a')).find((a) =>
        a.textContent?.includes('libro diario'),
      );
      expect(enlace?.getAttribute('href')).toBe('/contabilidad/diario');
      expect(aviso.errorApi).not.toHaveBeenCalled();
    });

    it('sin plan_cuentas.ver el mayor funciona por enlace', async () => {
      const f = crear({
        permisos: ['libro_mayor'],
        query: { idCuenta: '2' },
      });
      await asentar(f);
      expect(mayor.calls.mostRecent().args[0].idCuenta).toBe(2);
      expect(el(f).textContent).toContain(
        '1.1.4.01 · Inventario de mercaderías',
      );
    });
  });

  describe('con cuenta', () => {
    it('lee la cuenta, el producto, el rango y la página de la URL', async () => {
      const f = crear({
        query: {
          idCuenta: '2',
          idProducto: '7',
          desde: '2026-01-01',
          hasta: '2026-12-09',
          pagina: '2',
        },
      });
      await asentar(f);
      expect(mayor.calls.mostRecent().args[0]).toEqual({
        idCuenta: 2,
        idProducto: 7,
        desde: '2026-01-01',
        hasta: '2026-12-09',
        pagina: 2,
        tamano: 50,
      });
    });

    it('muestra la cuenta, el saldo anterior, los movimientos con su saldo, los totales y la ayuda del 1 de enero', async () => {
      const f = crear({ query: { idCuenta: '2' } });
      await asentar(f);
      const texto = el(f).textContent ?? '';
      expect(texto).toContain('1.1.4.01 · Inventario de mercaderías');
      expect(texto).toContain('Activo');
      expect(texto).toContain('naturaleza Deudora');
      expect(texto).toContain('Saldo anterior al 01/12/2026');
      expect(texto).toContain('Bs 100,00');
      expect(texto).toContain('Compra N° 12');
      expect(texto).toContain('L1 · Leche');
      expect(texto).toContain('Bs 150,00');
      expect(texto).toContain('Bs 130,00');
      const totales = el(f).querySelector('.mayor-totales')?.textContent ?? '';
      expect(totales).toContain('Total debe');
      expect(totales).toContain('Bs 50,00');
      expect(totales).toContain('Saldo final al 09/12/2026');
      expect(texto).toContain('vuelven a cero cada 1 de enero');
      // Lo que es cero no se escribe.
      const filas = Array.from(el(f).querySelectorAll('tr.mat-mdc-row'));
      const celdas = filas.map((tr) =>
        Array.from(tr.querySelectorAll('td')).map((td) =>
          td.textContent?.trim(),
        ),
      );
      expect(celdas[0][5]).toBe('Bs 50,00');
      expect(celdas[0][6]).toBe('');
      expect(celdas[1][5]).toBe('');
      expect(celdas[1][6]).toBe('Bs 20,00');
    });

    it('el documento se enlaza solo si el rol puede ver su módulo', async () => {
      const con = crear({ query: { idCuenta: '2' } });
      await asentar(con);
      const enlace = Array.from(el(con).querySelectorAll('a')).find((a) =>
        a.textContent?.includes('Compra 12'),
      );
      expect(enlace?.getAttribute('href')).toBe('/compras/4');
      TestBed.resetTestingModule();
      const sin = crear({
        query: { idCuenta: '2' },
        permisos: ['libro_mayor'],
      });
      await asentar(sin);
      expect(el(sin).textContent).toContain('Compra 12');
      expect(
        Array.from(el(sin).querySelectorAll('a')).some((a) =>
          a.textContent?.includes('Compra 12'),
        ),
      ).toBeFalse();
    });

    it('el selector de cuenta no ofrece la agrupadora', async () => {
      const f = crear({ query: { idCuenta: '2' } });
      await asentar(f);
      const componente = f.componentInstance as unknown as {
        cuentasConMovimientos(): CuentaDelPlan[];
      };
      expect(componente.cuentasConMovimientos().map((c) => c.codigo)).toEqual([
        '1.1.1.01',
        '1.1.4.01',
      ]);
    });

    it('el filtro de producto aparece solo en una cuenta con auxiliar y con productos.ver', async () => {
      const con = crear({ query: { idCuenta: '2' } });
      await asentar(con);
      expect(
        con.debugElement.query(By.directive(BuscadorProductoComponent)),
      ).not.toBeNull();
      TestBed.resetTestingModule();
      const sinAux = crear({ query: { idCuenta: '1' } });
      await asentar(sinAux);
      expect(
        sinAux.debugElement.query(By.directive(BuscadorProductoComponent)),
      ).toBeNull();
      TestBed.resetTestingModule();
      const sinPermiso = crear({
        query: { idCuenta: '2' },
        permisos: ['libro_mayor', 'plan_cuentas'],
      });
      await asentar(sinPermiso);
      expect(
        sinPermiso.debugElement.query(By.directive(BuscadorProductoComponent)),
      ).toBeNull();
    });

    it('elegir un producto consulta el auxiliar, vuelve a la página 1 y queda en la URL', async () => {
      const f = crear({ query: { idCuenta: '2', pagina: '3' } });
      await asentar(f);
      interno(f).elegirProducto(LECHE);
      await asentar(f);
      const filtro = mayor.calls.mostRecent().args[0];
      expect(filtro.idProducto).toBe(7);
      expect(filtro.pagina).toBe(1);
      expect(navegar.calls.mostRecent().args[1].queryParams).toEqual(
        jasmine.objectContaining({ idCuenta: 2, idProducto: 7, pagina: null }),
      );
    });

    it('si el backend devuelve el producto del auxiliar, se muestra', async () => {
      const f = crear({
        query: { idCuenta: '2', idProducto: '7' },
        respuesta: () =>
          of(
            mayorDe(INVENTARIO, {
              producto: { idProducto: 7, codigo: 'L1', nombre: 'Leche' },
            }),
          ),
      });
      await asentar(f);
      expect(el(f).querySelector('.mayor-detalle')?.textContent).toContain(
        'L1 · Leche',
      );
    });

    it('cambiar de cuenta quita el producto, vuelve a la página 1 y consulta', async () => {
      const f = crear({
        query: { idCuenta: '2', idProducto: '7', pagina: '2' },
      });
      await asentar(f);
      interno(f).cambiarCuenta(1);
      await asentar(f);
      const filtro = mayor.calls.mostRecent().args[0];
      expect(filtro.idCuenta).toBe(1);
      expect(filtro.idProducto).toBeUndefined();
      expect(filtro.pagina).toBe(1);
    });

    it('«Este mes» y «Este año» ponen el rango y consultan', async () => {
      const f = crear({ query: { idCuenta: '2' } });
      await asentar(f);
      const hoy = hoyEnNegocio();
      interno(f).esteAnio();
      await asentar(f);
      let filtro = mayor.calls.mostRecent().args[0];
      expect(filtro.desde).toBe(`${hoy.slice(0, 4)}-01-01`);
      expect(filtro.hasta).toBe(hoy);
      interno(f).esteMes();
      await asentar(f);
      filtro = mayor.calls.mostRecent().args[0];
      expect(filtro.desde).toBe(`${hoy.slice(0, 8)}01`);
    });

    it('no consulta si «desde» es posterior a «hasta»', async () => {
      const f = crear({ query: { idCuenta: '2' } });
      await asentar(f);
      const antes = mayor.calls.count();
      interno(f).form.patchValue({
        desde: new Date(2026, 11, 10),
        hasta: new Date(2026, 11, 1),
      });
      interno(f).buscar();
      f.detectChanges();
      expect(mayor.calls.count()).toBe(antes);
      expect(el(f).querySelector('[role="alert"]')).not.toBeNull();
    });

    it('la paginación consulta la página pedida', async () => {
      const f = crear({ query: { idCuenta: '2' } });
      await asentar(f);
      interno(f).cambiarPagina({ pageIndex: 1 });
      await asentar(f);
      expect(mayor.calls.mostRecent().args[0].pagina).toBe(2);
    });

    it('el 400 (la cuenta no lleva auxiliar) y el 404 se avisan con el texto del backend y no dejan datos viejos', async () => {
      const f = crear({
        query: { idCuenta: '1', idProducto: '7' },
        respuesta: () =>
          throwError(
            () =>
              new HttpErrorResponse({
                status: 400,
                error: {
                  message: 'La cuenta 1.1.1.01 no lleva auxiliar por producto.',
                },
              }),
          ),
      });
      await asentar(f);
      expect(aviso.errorApi).toHaveBeenCalled();
      expect(el(f).querySelector('table')).toBeNull();
    });
  });
});

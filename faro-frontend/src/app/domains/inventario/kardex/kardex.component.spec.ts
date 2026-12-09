import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import localeEs from '@angular/common/locales/es';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { es } from 'date-fns/locale';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { Kardex } from '../models/inventario.model';
import { InventarioService } from '../services/inventario.service';
import { KardexComponent } from './kardex.component';

const KARDEX: Kardex = {
  producto: { idProducto: 7, codigo: 'L1', nombre: 'Leche', unidad: 'LITRO' },
  desde: '2026-12-01',
  hasta: '2026-12-08',
  saldoAnterior: { cantidad: '10.000', valor: '50.00' },
  items: [
    {
      idKardexMovimiento: 1,
      fecha: '2026-12-02',
      tipo: 'ENTRADA',
      esAnulacion: false,
      documento: { tipo: 'COMPRA', id: 4, numero: 12 },
      cantidad: '5.000',
      costoUnitario: '5.0000',
      valor: '25.00',
      saldoCantidad: '15.000',
      saldoValor: '75.00',
    },
    {
      idKardexMovimiento: 2,
      fecha: '2026-12-03',
      tipo: 'SALIDA',
      esAnulacion: false,
      documento: { tipo: 'AJUSTE_INVENTARIO', id: 9, numero: 3 },
      cantidad: '2.000',
      costoUnitario: '5.0000',
      valor: '10.00',
      saldoCantidad: '13.000',
      saldoValor: '65.00',
    },
    {
      idKardexMovimiento: 3,
      fecha: '2026-12-04',
      tipo: 'ENTRADA',
      esAnulacion: true,
      documento: { tipo: 'AJUSTE_INVENTARIO', id: 9, numero: 3 },
      cantidad: '2.000',
      costoUnitario: '5.0000',
      valor: '10.00',
      saldoCantidad: '15.000',
      saldoValor: '75.00',
    },
  ],
  total: 3,
  pagina: 1,
  tamano: 50,
};

function sinCostos(k: Kardex): Kardex {
  return {
    ...k,
    saldoAnterior: { cantidad: k.saldoAnterior.cantidad },
    items: k.items.map((m) => {
      const resto = { ...m };
      delete resto.costoUnitario;
      delete resto.valor;
      delete resto.saldoValor;
      return resto;
    }),
  };
}

describe('KardexComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let kardex: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  /** Los módulos que el rol puede ver; por defecto, todos. */
  function crear(
    respuesta: unknown = of(KARDEX),
    permisos: string[] | 'todos' = 'todos',
  ) {
    kardex = jasmine.createSpy('kardex').and.returnValue(respuesta);
    aviso = jasmine.createSpyObj('AvisoService', ['error', 'errorApi']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideDateFnsAdapter(),
        { provide: MAT_DATE_LOCALE, useValue: es },
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ idProducto: '7' }) },
          },
        },
        { provide: InventarioService, useValue: { kardex } },
        { provide: AvisoService, useValue: aviso },
        {
          provide: SessionService,
          useValue: {
            puedeVer: (m: string) =>
              permisos === 'todos' || permisos.includes(m),
          },
        },
      ],
    });
    const f = TestBed.createComponent(KardexComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  interface Interno {
    form: KardexComponent['form'];
    buscar(): void;
    cambiarPagina(e: { pageIndex: number }): void;
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;

  it('al abrir no manda fechas: el backend usa el mes en curso y la pantalla muestra ese rango', async () => {
    const f = crear();
    await asentar(f);
    const filtro = kardex.calls.mostRecent().args[1];
    expect(kardex.calls.mostRecent().args[0]).toBe(7);
    expect(filtro.desde).toBeUndefined();
    expect(filtro.hasta).toBeUndefined();
    const v = interno(f).form.getRawValue();
    expect(v.desde?.getDate()).toBe(1);
    expect(v.desde?.getMonth()).toBe(11);
    expect(v.hasta?.getDate()).toBe(8);
  });

  it('muestra el producto, el saldo anterior y el saldo después de cada movimiento', async () => {
    const f = crear();
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('L1 · Leche');
    expect(texto).toContain('Saldo anterior al 01/12/2026');
    expect(texto).toContain('10,000');
    expect(texto).toContain('Bs 50,00');
    expect(texto).toContain('Compra 12');
    expect(texto).toContain('Ajuste 3');
    expect(texto).toContain('15,000');
    expect(texto).toContain('13,000');
    expect(texto).toContain('Costo unitario');
    expect(texto).toContain('Bs 5,0000');
  });

  it('un producto por unidad muestra las cantidades enteras', async () => {
    const f = crear(
      of({
        ...KARDEX,
        producto: { ...KARDEX.producto, unidad: 'UNIDAD' as const },
      }),
    );
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(texto).not.toContain('10,000');
    expect(texto).toContain('15');
    expect(texto).not.toContain('15,000');
  });

  it('marca la anulación con ícono y texto; enlazan la compra y el ajuste', async () => {
    const f = crear();
    await asentar(f);
    expect(el(f).querySelectorAll('.kardex-anulacion').length).toBe(1);
    expect(el(f).querySelector('.kardex-anulacion')?.textContent).toContain(
      'Anulación',
    );
    expect(el(f).querySelector('.kardex-anulacion mat-icon')).not.toBeNull();
    const enlaces = Array.from(el(f).querySelectorAll('td a')).map((a) =>
      a.getAttribute('href'),
    );
    expect(enlaces).toEqual([
      '/compras/4',
      '/ajustes-inventario/9',
      '/ajustes-inventario/9',
    ]);
    expect(el(f).textContent).toContain('Compra 12');
  });

  describe('enlaces a los documentos según el permiso', () => {
    const unSoloMovimiento = (
      tipo: 'COMPRA' | 'VENTA' | 'AJUSTE_INVENTARIO',
    ): Kardex => ({
      ...KARDEX,
      items: [
        {
          ...KARDEX.items[0],
          documento: { tipo, id: 9, numero: 3 },
        },
      ],
      total: 1,
    });
    const casos: [
      'COMPRA' | 'VENTA' | 'AJUSTE_INVENTARIO',
      string,
      string,
      string,
    ][] = [
      ['COMPRA', 'compras', '/compras/9', 'Compra 3'],
      ['VENTA', 'ventas', '/ventas/9', 'Venta 3'],
      [
        'AJUSTE_INVENTARIO',
        'ajustes_inventario',
        '/ajustes-inventario/9',
        'Ajuste 3',
      ],
    ];
    for (const [tipo, modulo, ruta, texto] of casos) {
      it(`${tipo}: enlaza con ${modulo}.ver y, sin él, queda como texto`, async () => {
        const con = crear(of(unSoloMovimiento(tipo)), [modulo]);
        await asentar(con);
        const enlace = Array.from(el(con).querySelectorAll('td a')).find((a) =>
          a.textContent?.includes(texto),
        );
        expect(enlace?.getAttribute('href')).toBe(ruta);
        TestBed.resetTestingModule();
        const sin = crear(of(unSoloMovimiento(tipo)), ['inventario']);
        await asentar(sin);
        expect(el(sin).textContent).toContain(texto);
        expect(
          Array.from(el(sin).querySelectorAll('td a')).some((a) =>
            a.textContent?.includes(texto),
          ),
        ).toBeFalse();
      });
    }

    it('un permiso de otro módulo no abre el documento', async () => {
      const f = crear(of(unSoloMovimiento('VENTA')), ['compras']);
      await asentar(f);
      expect(el(f).querySelectorAll('td a').length).toBe(0);
    });
  });

  it('sin ver_costos no pinta costos, valores ni saldo valorado', async () => {
    const f = crear(of(sinCostos(KARDEX)));
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(texto).not.toContain('Costo unitario');
    expect(texto).not.toContain('Saldo valorado');
    expect(texto).not.toContain('Bs');
    expect(texto).toContain('10,000');
  });

  it('consulta con el rango elegido y vuelve a la página 1', async () => {
    const f = crear();
    await asentar(f);
    interno(f).cambiarPagina({ pageIndex: 1 });
    await asentar(f);
    expect(kardex.calls.mostRecent().args[1].pagina).toBe(2);
    interno(f).form.patchValue({
      desde: new Date(2026, 10, 1),
      hasta: new Date(2026, 10, 30),
    });
    interno(f).buscar();
    await asentar(f);
    const filtro = kardex.calls.mostRecent().args[1];
    expect(filtro.desde).toBe('2026-11-01');
    expect(filtro.hasta).toBe('2026-11-30');
    expect(filtro.pagina).toBe(1);
  });

  it('no consulta si «desde» es posterior a «hasta»', async () => {
    const f = crear();
    await asentar(f);
    const antes = kardex.calls.count();
    interno(f).form.patchValue({
      desde: new Date(2026, 11, 10),
      hasta: new Date(2026, 11, 1),
    });
    interno(f).buscar();
    f.detectChanges();
    expect(kardex.calls.count()).toBe(antes);
    expect(el(f).querySelector('[role="alert"]')).not.toBeNull();
  });

  it('un producto inexistente (404) se explica y se avisa', async () => {
    const f = crear(throwError(() => new HttpErrorResponse({ status: 404 })));
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(el(f).textContent).toContain('No se encontró el producto');
    expect(el(f).querySelector('table')).toBeNull();
  });

  it('un rango sin movimientos lo dice', async () => {
    const f = crear(of({ ...KARDEX, items: [], total: 0 }));
    await asentar(f);
    expect(el(f).textContent).toContain('No hay movimientos en este rango');
  });
});

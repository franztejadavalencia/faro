import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import { provideRouter } from '@angular/router';
import { es } from 'date-fns/locale';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ProveedorService } from '../../catalogo/services/proveedor.service';
import { CompraResumen } from '../models/compra.model';
import { CompraService } from '../services/compra.service';
import { ComprasComponent } from './compras.component';

const COMPRA: CompraResumen = {
  idCompra: 3,
  numero: 3,
  fecha: '2026-12-02',
  proveedor: { idProveedor: 4, nombre: 'Distribuidora Andina' },
  regimen: { idRegimen: 1, codigo: 'GENERAL', nombre: 'General' },
  conFactura: true,
  numeroFactura: '1234',
  medioPago: 'BANCO',
  cantidadLineas: 2,
  totalBruto: '100.00',
  totalDescuento: '0.00',
  totalIva: '13.00',
  totalNeto: '87.00',
  anulado: false,
  motivoAnulacion: null,
  usuarioAnulacion: null,
};
const ANULADA: CompraResumen = {
  ...COMPRA,
  idCompra: 4,
  numero: 4,
  proveedor: null,
  conFactura: false,
  numeroFactura: null,
  medioPago: 'EFECTIVO',
  anulado: true,
  motivoAnulacion: 'Se cargó dos veces',
};

describe('ComprasComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let listar: jasmine.Spy;
  let proveedores: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    opts: {
      crear?: boolean;
      conCostos?: boolean;
      verProveedores?: boolean;
    } = {},
  ) {
    const {
      crear: puede = true,
      conCostos = true,
      verProveedores = true,
    } = opts;
    listar = jasmine.createSpy('listar').and.callFake((f) => {
      const items = f.incluirAnulados ? [COMPRA, ANULADA] : [COMPRA];
      return of({
        items: conCostos
          ? items
          : items.map((c) => {
              const resto = { ...c };
              delete resto.totalBruto;
              delete resto.totalDescuento;
              delete resto.totalIva;
              delete resto.totalNeto;
              return resto;
            }),
        total: items.length,
        pagina: 1,
        tamano: 50,
      });
    });
    proveedores = jasmine.createSpy('proveedores').and.returnValue(
      of({
        items: [{ idProveedor: 4, nombre: 'Distribuidora Andina' }],
        total: 1,
        pagina: 1,
        tamano: 100,
      }),
    );
    aviso = jasmine.createSpyObj('AvisoService', ['error', 'errorApi']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideDateFnsAdapter(),
        { provide: MAT_DATE_LOCALE, useValue: es },
        provideRouter([]),
        { provide: CompraService, useValue: { listar } },
        { provide: ProveedorService, useValue: { listar: proveedores } },
        {
          provide: SessionService,
          useValue: {
            puedeCrear: () => puede,
            puedeVer: () => verProveedores,
          },
        },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(ComprasComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  interface Interno {
    form: ComprasComponent['form'];
    buscar(): void;
    limpiar(): void;
    cambiarPagina(e: { pageIndex: number }): void;
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;

  it('al abrir no manda filtros: el backend usa el mes en curso sin anuladas, y la pantalla lo dice', async () => {
    const f = crear();
    await asentar(f);
    const filtro = listar.calls.mostRecent().args[0];
    expect(filtro.desde).toBeUndefined();
    expect(filtro.hasta).toBeUndefined();
    expect(filtro.incluirAnulados).toBeUndefined();
    expect(el(f).textContent).toContain('mes en curso, sin las anuladas');
    expect(el(f).querySelectorAll('tr.mat-mdc-row').length).toBe(1);
  });

  it('muestra número, fecha, proveedor, factura, pago, líneas y total pagado', async () => {
    const f = crear();
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('02/12/2026');
    expect(texto).toContain('Distribuidora Andina');
    expect(texto).toContain('Con factura N.º 1234');
    expect(texto).toContain('Banco');
    expect(texto).toContain('Total pagado');
    expect(texto).toContain('Bs 100,00');
    expect(
      el(f)
        .querySelector('a[aria-label="Ver la compra 3"]')
        ?.getAttribute('href'),
    ).toBe('/compras/3');
  });

  it('sin ver_costos no pinta el total', async () => {
    const f = crear({ conCostos: false });
    await asentar(f);
    expect(el(f).textContent).not.toContain('Total pagado');
    expect(el(f).textContent).not.toContain('Bs');
  });

  it('con «Ver también las anuladas» muestra «Sin proveedor», «Sin factura» y el estado con ícono y texto', async () => {
    const f = crear();
    await asentar(f);
    interno(f).form.patchValue({ incluirAnulados: true });
    interno(f).buscar();
    await asentar(f);
    expect(listar.calls.mostRecent().args[0].incluirAnulados).toBeTrue();
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('Sin proveedor');
    expect(texto).toContain('Sin factura');
    expect(el(f).querySelector('.compras-anulada')?.textContent).toContain(
      'Anulada',
    );
    expect(el(f).querySelector('.compras-anulada mat-icon')).not.toBeNull();
  });

  it('filtra por rango y proveedor, vuelve a la página 1; limpiar vuelve al mes en curso', async () => {
    const f = crear();
    await asentar(f);
    interno(f).cambiarPagina({ pageIndex: 2 });
    interno(f).form.patchValue({
      desde: new Date(2026, 10, 1),
      hasta: new Date(2026, 10, 30),
      idProveedor: 4,
    });
    interno(f).buscar();
    await asentar(f);
    let filtro = listar.calls.mostRecent().args[0];
    expect(filtro.desde).toBe('2026-11-01');
    expect(filtro.hasta).toBe('2026-11-30');
    expect(filtro.idProveedor).toBe(4);
    expect(filtro.pagina).toBe(1);
    interno(f).limpiar();
    await asentar(f);
    filtro = listar.calls.mostRecent().args[0];
    expect(filtro.desde).toBeUndefined();
    expect(filtro.idProveedor).toBeUndefined();
  });

  it('no consulta si «desde» es posterior a «hasta»', async () => {
    const f = crear();
    await asentar(f);
    const antes = listar.calls.count();
    interno(f).form.patchValue({
      desde: new Date(2026, 11, 10),
      hasta: new Date(2026, 11, 1),
    });
    interno(f).buscar();
    f.detectChanges();
    expect(listar.calls.count()).toBe(antes);
    expect(el(f).querySelector('[role="alert"]')).not.toBeNull();
  });

  it('«Nueva compra» solo aparece con permiso de crear', async () => {
    const con = crear();
    await asentar(con);
    const nueva = Array.from(el(con).querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Nueva compra'),
    );
    expect(nueva?.getAttribute('href')).toBe('/compras/nueva');
    TestBed.resetTestingModule();
    const sin = crear({ crear: false });
    await asentar(sin);
    expect(el(sin).textContent).not.toContain('Nueva compra');
  });

  it('sin proveedores.ver no pide proveedores ni muestra el filtro', async () => {
    const f = crear({ verProveedores: false });
    await asentar(f);
    expect(proveedores).not.toHaveBeenCalled();
    expect(el(f).querySelector('mat-select')).toBeNull();
    expect(aviso.errorApi).not.toHaveBeenCalled();
  });

  it('un error al cargar se avisa', async () => {
    const f = crear();
    listar.and.returnValue(throwError(() => new Error('x')));
    interno(f).cambiarPagina({ pageIndex: 0 });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
  });
});

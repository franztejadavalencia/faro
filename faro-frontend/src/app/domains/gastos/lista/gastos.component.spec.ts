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
import { CategoriaGastoService } from '../../negocio/services/categoria-gasto.service';
import { Gasto } from '../models/gasto.model';
import { GastoService } from '../services/gasto.service';
import { GastosComponent } from './gastos.component';

const LUZ: Gasto = {
  idGasto: 3,
  numero: 3,
  fecha: '2026-12-02',
  categoria: { idCategoriaGasto: 4, nombre: 'Servicios básicos' },
  descripcion: 'Luz de diciembre',
  regimen: { idRegimen: 1, codigo: 'GENERAL', nombre: 'General' },
  conFactura: true,
  numeroFactura: '1234',
  medioPago: 'BANCO',
  bruto: '350.00',
  iva: '45.50',
  neto: '304.50',
  esRecurrente: true,
  idGastoOrigen: null,
  anulado: false,
  motivoAnulacion: null,
  usuarioAnulacion: null,
};
const ANULADO: Gasto = {
  ...LUZ,
  idGasto: 4,
  numero: 4,
  descripcion: 'Limpieza',
  conFactura: false,
  numeroFactura: null,
  medioPago: 'EFECTIVO',
  esRecurrente: false,
  anulado: true,
  motivoAnulacion: 'Cargado dos veces',
};
const RESUMEN = {
  cantidad: 1,
  totalBruto: '350.00',
  totalIva: '45.50',
  totalNeto: '304.50',
};

describe('GastosComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let listar: jasmine.Spy;
  let categorias: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(opts: { crear?: boolean; verCategorias?: boolean } = {}) {
    const { crear: puede = true, verCategorias = true } = opts;
    listar = jasmine.createSpy('listar').and.callFake((f) => {
      const items = f.incluirAnulados ? [LUZ, ANULADO] : [LUZ];
      return of({
        items,
        total: items.length,
        pagina: 1,
        tamano: 50,
        resumen: RESUMEN,
      });
    });
    categorias = jasmine.createSpy('categorias').and.returnValue(
      of([
        {
          idCategoriaGasto: 4,
          nombre: 'Servicios básicos',
          activa: true,
          cuenta: { idCuenta: 1, codigo: '5.2.1.01', nombre: 'Servicios' },
        },
      ]),
    );
    aviso = jasmine.createSpyObj('AvisoService', ['error', 'errorApi']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideDateFnsAdapter(),
        { provide: MAT_DATE_LOCALE, useValue: es },
        provideRouter([]),
        { provide: GastoService, useValue: { listar } },
        { provide: CategoriaGastoService, useValue: { listar: categorias } },
        {
          provide: SessionService,
          useValue: { puedeCrear: () => puede, puedeVer: () => verCategorias },
        },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(GastosComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  interface Interno {
    form: GastosComponent['form'];
    buscar(): void;
    limpiar(): void;
    cambiarPagina(e: { pageIndex: number }): void;
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;

  it('al abrir no manda fechas: el backend usa el mes en curso sin anulados, y la pantalla lo dice', async () => {
    const f = crear();
    await asentar(f);
    const filtro = listar.calls.mostRecent().args[0];
    expect(filtro.desde).toBeUndefined();
    expect(filtro.hasta).toBeUndefined();
    expect(filtro.incluirAnulados).toBeUndefined();
    expect(filtro.conFactura).toBeUndefined();
    expect(el(f).textContent).toContain('mes en curso, sin los anulados');
    expect(el(f).querySelectorAll('tr.mat-mdc-row').length).toBe(1);
  });

  it('muestra número, fecha, categoría, descripción, factura, pago, monto y si se repite', async () => {
    const f = crear();
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('02/12/2026');
    expect(texto).toContain('Servicios básicos');
    expect(texto).toContain('Luz de diciembre');
    expect(texto).toContain('Con factura N.º 1234');
    expect(texto).toContain('Banco');
    expect(texto).toContain('Bs 350,00');
    expect(el(f).querySelector('.gastos-recurrente mat-icon')).not.toBeNull();
    expect(el(f).querySelector('.gastos-recurrente')?.textContent).toContain(
      'Cada mes',
    );
    expect(
      el(f)
        .querySelector('a[aria-label="Ver el gasto 3"]')
        ?.getAttribute('href'),
    ).toBe('/gastos/3');
  });

  it('muestra el resumen de todo el filtro, sin contar los anulados', async () => {
    const f = crear();
    await asentar(f);
    const resumen = el(f).querySelector('.gastos-resumen')?.textContent ?? '';
    expect(resumen).toContain('Total pagado');
    expect(resumen).toContain('Bs 350,00');
    expect(resumen).toContain('IVA');
    expect(resumen).toContain('Bs 45,50');
    expect(resumen).toContain('Neto');
    expect(resumen).toContain('Bs 304,50');
    expect(el(f).textContent).toContain('no cuenta los gastos anulados');
  });

  it('con «Ver también los anulados» muestra el estado con ícono y texto', async () => {
    const f = crear();
    await asentar(f);
    interno(f).form.patchValue({ incluirAnulados: true });
    interno(f).buscar();
    await asentar(f);
    expect(listar.calls.mostRecent().args[0].incluirAnulados).toBeTrue();
    expect(el(f).querySelector('.gastos-anulado')?.textContent).toContain(
      'Anulado',
    );
    expect(el(f).querySelector('.gastos-anulado mat-icon')).not.toBeNull();
    expect(el(f).textContent).toContain('Sin factura');
  });

  it('filtra por rango, categoría, factura y recurrentes; el false de «sin factura» sí se manda', async () => {
    const f = crear();
    await asentar(f);
    interno(f).cambiarPagina({ pageIndex: 2 });
    interno(f).form.patchValue({
      desde: new Date(2026, 10, 1),
      hasta: new Date(2026, 10, 30),
      idCategoriaGasto: 4,
      conFactura: false,
      soloRecurrentes: true,
    });
    interno(f).buscar();
    await asentar(f);
    let filtro = listar.calls.mostRecent().args[0];
    expect(filtro.desde).toBe('2026-11-01');
    expect(filtro.hasta).toBe('2026-11-30');
    expect(filtro.idCategoriaGasto).toBe(4);
    expect(filtro.conFactura).toBeFalse();
    expect(filtro.soloRecurrentes).toBeTrue();
    expect(filtro.pagina).toBe(1);
    interno(f).limpiar();
    await asentar(f);
    filtro = listar.calls.mostRecent().args[0];
    expect(filtro.desde).toBeUndefined();
    expect(filtro.conFactura).toBeUndefined();
    expect(filtro.soloRecurrentes).toBeUndefined();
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

  it('«Nuevo gasto» y «Copiar del mes anterior» solo aparecen con permiso de crear', async () => {
    const con = crear();
    await asentar(con);
    const enlaces = Array.from(el(con).querySelectorAll('a'));
    const hrefs = (texto: string) =>
      enlaces.find((a) => a.textContent?.includes(texto))?.getAttribute('href');
    expect(hrefs('Nuevo gasto')).toBe('/gastos/nuevo');
    expect(hrefs('Copiar del mes anterior')).toBe('/gastos/recurrentes');
    TestBed.resetTestingModule();
    const sin = crear({ crear: false });
    await asentar(sin);
    expect(el(sin).textContent).not.toContain('Nuevo gasto');
    expect(el(sin).textContent).not.toContain('Copiar del mes anterior');
  });

  it('el filtro por categoría incluye las desactivadas y solo existe con categorias_gasto.ver', async () => {
    const f = crear();
    await asentar(f);
    expect(categorias).toHaveBeenCalledWith(true);
    expect(el(f).textContent).toContain('Categoría');
    TestBed.resetTestingModule();
    const sin = crear({ verCategorias: false });
    await asentar(sin);
    expect(categorias).not.toHaveBeenCalled();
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

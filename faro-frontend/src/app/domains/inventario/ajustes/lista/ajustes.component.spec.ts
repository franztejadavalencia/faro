import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import { provideRouter } from '@angular/router';
import { es } from 'date-fns/locale';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { AjusteResumen } from '../../models/ajuste.model';
import { AjusteInventarioService } from '../../services/ajuste-inventario.service';
import { AjustesComponent } from './ajustes.component';

const MERMA: AjusteResumen = {
  idAjusteInventario: 3,
  numero: 3,
  fecha: '2026-12-02',
  tipo: 'MERMA',
  motivo: 'Se cayó la caja',
  cantidadLineas: 2,
  totalValor: '12.50',
  anulado: false,
  motivoAnulacion: null,
  usuarioAnulacion: null,
};
const ANULADO: AjusteResumen = {
  ...MERMA,
  idAjusteInventario: 4,
  numero: 4,
  tipo: 'CONTEO',
  anulado: true,
  motivoAnulacion: 'Error',
  usuarioAnulacion: { idUsuario: 1, nombre: 'Rosa' },
};

describe('AjustesComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let listar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(opts: { crear?: boolean; conCostos?: boolean } = {}) {
    const { crear: puede = true, conCostos = true } = opts;
    listar = jasmine.createSpy('listar').and.callFake((f) => {
      const items = f.incluirAnulados ? [MERMA, ANULADO] : [MERMA];
      return of({
        items: conCostos
          ? items
          : items.map((a) => {
              const resto = { ...a };
              delete resto.totalValor;
              return resto;
            }),
        total: items.length,
        pagina: 1,
        tamano: 50,
      });
    });
    aviso = jasmine.createSpyObj('AvisoService', ['error', 'errorApi']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideDateFnsAdapter(),
        { provide: MAT_DATE_LOCALE, useValue: es },
        provideRouter([]),
        { provide: AjusteInventarioService, useValue: { listar } },
        { provide: SessionService, useValue: { puedeCrear: () => puede } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(AjustesComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  interface Interno {
    form: AjustesComponent['form'];
    buscar(): void;
    limpiar(): void;
    cambiarPagina(e: { pageIndex: number }): void;
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;

  it('al abrir no manda filtros: el backend usa el mes en curso sin anulados, y la pantalla lo dice', async () => {
    const f = crear();
    await asentar(f);
    const filtro = listar.calls.mostRecent().args[0];
    expect(filtro.desde).toBeUndefined();
    expect(filtro.hasta).toBeUndefined();
    expect(filtro.incluirAnulados).toBeUndefined();
    expect(el(f).textContent).toContain('mes en curso, sin los anulados');
    expect(el(f).querySelectorAll('tr.mat-mdc-row').length).toBe(1);
  });

  it('muestra número, fecha, tipo en español, motivo, líneas y total', async () => {
    const f = crear();
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('02/12/2026');
    expect(texto).toContain('Merma');
    expect(texto).toContain('Se cayó la caja');
    expect(texto).toContain('Bs 12,50');
    expect(
      el(f)
        .querySelector('a[aria-label="Ver el ajuste 3"]')
        ?.getAttribute('href'),
    ).toBe('/ajustes-inventario/3');
  });

  it('sin ver_costos no pinta la columna de total', async () => {
    const f = crear({ conCostos: false });
    await asentar(f);
    expect(el(f).textContent).not.toContain('Total');
    expect(el(f).textContent).not.toContain('Bs');
  });

  it('con «Ver también los anulados» muestra el estado con ícono y texto', async () => {
    const f = crear();
    await asentar(f);
    interno(f).form.patchValue({ incluirAnulados: true, tipo: 'CONTEO' });
    interno(f).buscar();
    await asentar(f);
    const filtro = listar.calls.mostRecent().args[0];
    expect(filtro.incluirAnulados).toBeTrue();
    expect(filtro.tipo).toBe('CONTEO');
    expect(el(f).querySelector('.ajustes-anulado')?.textContent).toContain(
      'Anulado',
    );
    expect(el(f).querySelector('.ajustes-anulado mat-icon')).not.toBeNull();
    expect(el(f).textContent).toContain('Conteo físico');
  });

  it('filtra por rango y vuelve a la página 1; limpiar vuelve al mes en curso', async () => {
    const f = crear();
    await asentar(f);
    interno(f).cambiarPagina({ pageIndex: 2 });
    interno(f).form.patchValue({
      desde: new Date(2026, 10, 1),
      hasta: new Date(2026, 10, 30),
    });
    interno(f).buscar();
    await asentar(f);
    let filtro = listar.calls.mostRecent().args[0];
    expect(filtro.desde).toBe('2026-11-01');
    expect(filtro.hasta).toBe('2026-11-30');
    expect(filtro.pagina).toBe(1);
    interno(f).limpiar();
    await asentar(f);
    filtro = listar.calls.mostRecent().args[0];
    expect(filtro.desde).toBeUndefined();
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

  it('los dos botones de carga solo aparecen con permiso de crear', async () => {
    const con = crear();
    await asentar(con);
    expect(el(con).textContent).toContain('Nuevo ajuste');
    expect(el(con).textContent).toContain('Cargar inventario inicial');
    const inicial = Array.from(el(con).querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Cargar inventario inicial'),
    );
    expect(inicial?.getAttribute('href')).toBe(
      '/ajustes-inventario/nuevo?tipo=INICIAL',
    );
    TestBed.resetTestingModule();
    const sin = crear({ crear: false });
    await asentar(sin);
    expect(el(sin).textContent).not.toContain('Nuevo ajuste');
    expect(el(sin).textContent).not.toContain('Cargar inventario inicial');
  });

  it('un error al cargar se avisa', async () => {
    const f = crear();
    listar.and.returnValue(throwError(() => new Error('x')));
    interno(f).cambiarPagina({ pageIndex: 0 });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
  });
});

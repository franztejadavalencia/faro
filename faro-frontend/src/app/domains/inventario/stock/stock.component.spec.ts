import {
  ComponentFixture,
  fakeAsync,
  TestBed,
  tick,
} from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { AvisoService } from '@services/sistema/aviso.service';
import { LineaService } from '../../catalogo/services/linea.service';
import { StockProducto } from '../models/inventario.model';
import { InventarioService } from '../services/inventario.service';
import { StockComponent } from './stock.component';

const LECHE: StockProducto = {
  idProducto: 7,
  codigo: 'L1',
  nombre: 'Leche',
  unidad: 'LITRO',
  linea: { idLinea: 1, nombre: 'Lácteos' },
  stock: '1.500',
  stockMinimo: '2.000',
  bajoMinimo: true,
  costoPromedio: '5.2500',
  valor: '7.88',
};
const PAN: StockProducto = {
  ...LECHE,
  idProducto: 8,
  codigo: 'P1',
  nombre: 'Pan',
  unidad: 'UNIDAD',
  stock: '40.000',
  stockMinimo: '5.000',
  bajoMinimo: false,
  valor: '120.00',
};

describe('StockComponent', () => {
  let stock: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(opts: { conCostos?: boolean; conLineas?: boolean } = {}) {
    const { conCostos = true, conLineas = true } = opts;
    const sinCostos = (p: StockProducto): StockProducto => {
      const resto = { ...p };
      delete resto.costoPromedio;
      delete resto.valor;
      return resto;
    };
    stock = jasmine.createSpy('stock').and.callFake((f) => {
      const todos = f.soloBajoMinimo ? [LECHE] : [LECHE, PAN];
      return of({
        items: conCostos ? todos : todos.map(sinCostos),
        total: todos.length,
        pagina: 1,
        tamano: 50,
        ...(conCostos ? { totalValor: '127.88' } : {}),
      });
    });
    aviso = jasmine.createSpyObj('AvisoService', ['error', 'errorApi']);
    const lineas = conLineas
      ? of({
          items: [{ idLinea: 1, nombre: 'Lácteos', activa: true }],
          total: 1,
          pagina: 1,
          tamano: 100,
        })
      : throwError(() => new Error('403'));
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        { provide: InventarioService, useValue: { stock } },
        { provide: LineaService, useValue: { listar: () => lineas } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(StockComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  interface Interno {
    buscar(t: string): void;
    alternarBajoMinimo(v: boolean): void;
    filtrarPorLinea(id: number | null): void;
    cambiarPagina(e: { pageIndex: number }): void;
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;

  it('lista el stock con costos, valor total y aviso de mínimo con ícono y texto', async () => {
    const f = crear();
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(el(f).querySelectorAll('tr.mat-mdc-row').length).toBe(2);
    expect(texto).toContain('Costo promedio');
    expect(texto).toContain('Bs 127,88');
    expect(texto).toContain('Bajo el mínimo');
    // Por kilo, litro o metro, 3 decimales; por unidad, entero.
    expect(texto).toContain('1,500');
    expect(texto).toContain('2,000');
    expect(texto).not.toContain('40,000');
    expect(texto).toContain('40');
    expect(texto).not.toContain('5,000');
    expect(el(f).querySelectorAll('.stock-bajo mat-icon').length).toBe(1);
    // Bajo el mínimo en la página: 1
    expect(el(f).querySelector('.stock-resumen')?.textContent).toContain('1');
  });

  it('sin ver_costos no pinta costo, valor ni total', async () => {
    const f = crear({ conCostos: false });
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(texto).not.toContain('Costo promedio');
    expect(texto).not.toContain('Valor');
    expect(texto).toContain('Bajo el mínimo');
  });

  it('«Solo bajo el mínimo» vuelve a la página 1 y filtra en el servidor', async () => {
    const f = crear();
    await asentar(f);
    interno(f).cambiarPagina({ pageIndex: 2 });
    interno(f).alternarBajoMinimo(true);
    await asentar(f);
    const ultimo = stock.calls.mostRecent().args[0];
    expect(ultimo.soloBajoMinimo).toBeTrue();
    expect(ultimo.pagina).toBe(1);
    expect(el(f).querySelectorAll('tr.mat-mdc-row').length).toBe(1);
  });

  it('filtra por línea y pagina', async () => {
    const f = crear();
    await asentar(f);
    interno(f).filtrarPorLinea(1);
    await asentar(f);
    expect(stock.calls.mostRecent().args[0].idLinea).toBe(1);
    interno(f).cambiarPagina({ pageIndex: 1 });
    await asentar(f);
    expect(stock.calls.mostRecent().args[0].pagina).toBe(2);
  });

  it('la búsqueda espera 300 ms y no repite lo mismo', fakeAsync(() => {
    const f = crear();
    tick();
    const antes = stock.calls.count();
    interno(f).buscar('le');
    interno(f).buscar('lec');
    tick(299);
    expect(stock.calls.count()).toBe(antes);
    tick(1);
    expect(stock.calls.count()).toBe(antes + 1);
    expect(stock.calls.mostRecent().args[0].q).toBe('lec');
    interno(f).buscar('lec');
    tick(300);
    expect(stock.calls.count()).toBe(antes + 1);
  }));

  it('cada fila enlaza al kardex de su producto', async () => {
    const f = crear();
    await asentar(f);
    const enlace = el(f).querySelector('a[aria-label="Ver kardex de Leche"]');
    expect(enlace?.getAttribute('href')).toBe('/inventario/kardex/7');
  });

  it('sin permiso de líneas no muestra el filtro de línea', async () => {
    const f = crear({ conLineas: false });
    await asentar(f);
    expect(el(f).textContent).not.toContain('Todas');
    expect(el(f).querySelector('mat-select')).toBeNull();
    expect(aviso.errorApi).not.toHaveBeenCalled();
  });

  it('un error al cargar se avisa con el texto del backend', async () => {
    const f = crear();
    stock.and.returnValue(throwError(() => new Error('x')));
    interno(f).cambiarPagina({ pageIndex: 0 });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
  });
});

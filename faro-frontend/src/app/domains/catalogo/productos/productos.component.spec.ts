import { HttpErrorResponse } from '@angular/common/http';
import {
  ComponentFixture,
  fakeAsync,
  TestBed,
  tick,
} from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { Linea } from '../models/linea.model';
import { Producto } from '../models/producto.model';
import { LineaService } from '../services/linea.service';
import { ProductoService } from '../services/producto.service';
import { ProductosComponent } from './productos.component';

const LACTEOS: Linea = { idLinea: 1, nombre: 'Lácteos', activa: true };
const LECHE: Producto = {
  idProducto: 7,
  codigo: 'L1',
  nombre: 'Leche',
  unidad: 'LITRO',
  precioVenta: '8.50',
  stockMinimo: '2.000',
  activo: true,
  linea: LACTEOS,
  stock: '12.500',
  costoPromedio: '5.2500',
  valor: '65.63',
};
const PAN: Producto = {
  ...LECHE,
  idProducto: 8,
  codigo: 'P1',
  nombre: 'Pan',
  unidad: 'UNIDAD',
  stock: '40.000',
  activo: false,
};

describe('ProductosComponent', () => {
  let listar: jasmine.Spy;
  let lineas: jasmine.Spy;
  let desactivar: jasmine.Spy;
  let reactivar: jasmine.Spy;
  let confirmar: jasmine.Spy;
  let abrir: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    opts: {
      p?: { crear?: boolean; editar?: boolean; eliminar?: boolean };
      conCostos?: boolean;
      lineasActivas?: Linea[];
    } = {},
  ) {
    const { crear: c = true, editar = true, eliminar = true } = opts.p ?? {};
    const { conCostos = true, lineasActivas = [LACTEOS] } = opts;
    const sinCostos = (p: Producto): Producto => {
      const resto = { ...p };
      delete resto.costoPromedio;
      delete resto.valor;
      return resto;
    };
    listar = jasmine.createSpy('listar').and.callFake((f) => {
      const todos = f.incluirInactivos ? [LECHE, PAN] : [LECHE];
      return of({
        items: conCostos ? todos : todos.map(sinCostos),
        total: todos.length,
        pagina: 1,
        tamano: 50,
      });
    });
    lineas = jasmine.createSpy('lineas').and.returnValue(
      of({
        items: lineasActivas,
        total: lineasActivas.length,
        pagina: 1,
        tamano: 100,
      }),
    );
    desactivar = jasmine.createSpy('desactivar').and.returnValue(of(LECHE));
    reactivar = jasmine.createSpy('reactivar').and.returnValue(of(PAN));
    confirmar = jasmine.createSpy('confirmar').and.resolveTo(true);
    abrir = jasmine
      .createSpy('open')
      .and.callFake(() => ({ afterClosed: () => of(LECHE) }));
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        {
          provide: ProductoService,
          useValue: { listar, desactivar, reactivar },
        },
        { provide: LineaService, useValue: { listar: lineas } },
        {
          provide: SessionService,
          useValue: {
            puedeCrear: () => c,
            puedeEditar: () => editar,
            puedeEliminar: () => eliminar,
          },
        },
        { provide: ConfirmacionService, useValue: { confirmar } },
        { provide: MatDialog, useValue: { open: abrir } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(ProductosComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const boton = (f: ComponentFixture<unknown>, etiqueta: string) =>
    el(f).querySelector(
      `button[aria-label="${etiqueta}"]`,
    ) as HTMLButtonElement | null;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  interface Interno {
    alternarInactivos(v: boolean): void;
    filtrarPorLinea(id: number | null): void;
    buscar(t: string): void;
    nuevo(): Promise<void>;
    cambiarPagina(e: { pageIndex: number }): void;
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;

  it('lista con precio con formato, stock por su unidad y costo y valor si el backend los envía', async () => {
    const f = crear();
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('Leche');
    expect(texto).toContain('Bs 8,50');
    expect(texto).toContain('12,500');
    expect(texto).toContain('Costo promedio');
    expect(texto).toContain('Bs 5,2500');
    expect(texto).toContain('Bs 65,63');
  });

  it('sin ver_costos el backend los omite y las columnas no se pintan', async () => {
    const f = crear({ conCostos: false });
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('Leche');
    expect(texto).not.toContain('Costo promedio');
    expect(texto).not.toContain('Valor');
  });

  it('un desactivado lleva texto e ícono, y el stock por unidad se ve entero', async () => {
    const f = crear();
    await asentar(f);
    interno(f).alternarInactivos(true);
    await asentar(f);
    const fila = Array.from(el(f).querySelectorAll('tr.mat-mdc-row')).find(
      (r) => r.textContent?.includes('Pan'),
    )!;
    expect(fila.textContent).toContain('Desactivado');
    expect(fila.textContent).toMatch(/\s40\s/);
  });

  it('filtra por línea y por búsqueda (con espera) y vuelve a la página 1', fakeAsync(() => {
    const f = crear();
    tick();
    interno(f).cambiarPagina({ pageIndex: 2 });
    tick();
    expect(listar.calls.mostRecent().args[0].pagina).toBe(3);
    interno(f).filtrarPorLinea(1);
    tick();
    expect(listar.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ idLinea: 1, pagina: 1 }),
    );
    const n = listar.calls.count();
    interno(f).buscar('lec');
    tick(299);
    expect(listar.calls.count()).toBe(n);
    tick(1);
    expect(listar.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ q: 'lec', idLinea: 1, pagina: 1 }),
    );
  }));

  it('nuevo abre el formulario con las líneas activas', async () => {
    const f = crear();
    await asentar(f);
    await interno(f).nuevo();
    expect(abrir.calls.mostRecent().args[1].data).toEqual({
      lineas: [LACTEOS],
    });
  });

  it('sin líneas activas no abre el formulario: explica «Cree primero una línea» con enlace', async () => {
    const f = crear({ lineasActivas: [] });
    await asentar(f);
    await interno(f).nuevo();
    f.detectChanges();
    expect(abrir).not.toHaveBeenCalled();
    expect(el(f).textContent).toContain('Cree primero una línea');
    expect(el(f).querySelector('a[href="/lineas"]')).not.toBeNull();
  });

  it('editar abre el formulario con el producto', async () => {
    const f = crear();
    await asentar(f);
    boton(f, 'Editar producto')!.click();
    await asentar(f);
    expect(abrir.calls.mostRecent().args[1].data).toEqual({
      producto: LECHE,
      lineas: [LACTEOS],
    });
  });

  it('desactivar pide confirmación; reactivar con 409 muestra el texto del backend', async () => {
    const f = crear();
    await asentar(f);
    confirmar.and.resolveTo(false);
    boton(f, 'Desactivar producto')!.click();
    await asentar(f);
    expect(desactivar).not.toHaveBeenCalled();
    confirmar.and.resolveTo(true);
    boton(f, 'Desactivar producto')!.click();
    await asentar(f);
    expect(desactivar).toHaveBeenCalledOnceWith(7);

    interno(f).alternarInactivos(true);
    await asentar(f);
    reactivar.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );
    boton(f, 'Reactivar producto')!.click();
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
  });

  it('los permisos ocultan los botones', async () => {
    const f = crear({ p: { crear: false, editar: false, eliminar: false } });
    await asentar(f);
    expect(el(f).querySelector('tbody button, header button')).toBeNull();
  });
});

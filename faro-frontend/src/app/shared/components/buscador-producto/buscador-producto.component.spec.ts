import { Component, signal } from '@angular/core';
import {
  ComponentFixture,
  fakeAsync,
  TestBed,
  tick,
} from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { AvisoService } from '@services/sistema/aviso.service';
import { Producto } from '../../../domains/catalogo/models/producto.model';
import { ProductoService } from '../../../domains/catalogo/services/producto.service';
import { BuscadorProductoComponent } from './buscador-producto.component';

const LINEA = { idLinea: 1, nombre: 'Lácteos', activa: true };
const LECHE: Producto = {
  idProducto: 7,
  codigo: 'L1',
  nombre: 'Leche',
  unidad: 'LITRO',
  precioVenta: '8.50',
  stockMinimo: '2.000',
  activo: true,
  linea: LINEA,
  stock: '12.500',
};
const PAN: Producto = { ...LECHE, idProducto: 8, codigo: 'P1', nombre: 'Pan' };

@Component({
  imports: [BuscadorProductoComponent],
  template: `
    <app-buscador-producto
      [control]="control"
      [producto]="producto()"
      [excluir]="excluir()"
      (productoElegido)="elegidos.push($event)"
    />
  `,
})
class AnfitrionComponent {
  control = new FormControl<number | null>(null);
  producto = signal<Producto | null>(null);
  excluir = signal<number[]>([]);
  elegidos: (Producto | null)[] = [];
}

interface Interno {
  opciones(): Producto[];
  escribir(t: string): void;
}

describe('BuscadorProductoComponent', () => {
  let listar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(respuesta: unknown = of({ items: [LECHE, PAN] })) {
    listar = jasmine.createSpy('listar').and.returnValue(respuesta);
    aviso = jasmine.createSpyObj('AvisoService', ['errorApi']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: ProductoService, useValue: { listar } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(AnfitrionComponent);
    f.detectChanges();
    const buscador = f.debugElement.query(
      By.directive(BuscadorProductoComponent),
    ).componentInstance as BuscadorProductoComponent;
    return { f, buscador: buscador as unknown as Interno };
  }
  const nombres = (b: Interno) => b.opciones().map((p) => p.nombre);
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };

  it('espera 300 ms, pide hasta 20 activos y no busca con menos de 2 letras', fakeAsync(() => {
    const { buscador } = crear();
    buscador.escribir('l');
    tick(300);
    expect(listar).not.toHaveBeenCalled();
    buscador.escribir('le');
    buscador.escribir('lec');
    tick(299);
    expect(listar).not.toHaveBeenCalled();
    tick(1);
    expect(listar).toHaveBeenCalledTimes(1);
    expect(listar.calls.mostRecent().args[0]).toEqual({ q: 'lec', tamano: 20 });
    expect(nombres(buscador)).toEqual(['Leche', 'Pan']);
  }));

  it('excluye los productos que ya están en otras líneas', fakeAsync(() => {
    const { f, buscador } = crear();
    f.componentInstance.excluir.set([7]);
    f.detectChanges();
    buscador.escribir('le');
    tick(300);
    expect(nombres(buscador)).toEqual(['Pan']);
  }));

  it('conserva entre las opciones el producto que esta línea ya eligió, aunque esté en la lista de excluidos', fakeAsync(() => {
    const { f, buscador } = crear();
    f.componentInstance.producto.set(LECHE);
    f.componentInstance.excluir.set([7]);
    f.detectChanges();
    buscador.escribir('pa');
    tick(300);
    expect(nombres(buscador)).toEqual(['Leche', 'Pan']);
  }));

  it('borrar el texto deja las opciones sin resultados', fakeAsync(() => {
    const { buscador } = crear();
    buscador.escribir('le');
    tick(300);
    buscador.escribir('');
    tick(300);
    expect(buscador.opciones()).toEqual([]);
  }));

  it('un error de la búsqueda se avisa con el texto del backend', async () => {
    const { f, buscador } = crear(throwError(() => new Error('x')));
    buscador.escribir('le');
    await new Promise((r) => setTimeout(r, 320));
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
  });
});

import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, firstValueFrom, Subject } from 'rxjs';

import { AvisoService } from '@services/sistema/aviso.service';
import { ComboboxComponent } from '../combobox/combobox.component';
import { Producto } from '../../../domains/catalogo/models/producto.model';
import { ProductoService } from '../../../domains/catalogo/services/producto.service';

export const ESPERA_BUSQUEDA_MS = 300;
/** Resultados por búsqueda. */
const RESULTADOS_BUSQUEDA = 20;
const MINIMO_LETRAS = 2;

/**
 * Buscador de un producto activo en el servidor, por código o nombre (V3b y V4; mismo patrón que el buscador
 * de persona, decisión 270). Espera 300 ms, no busca con menos de 2 letras y pide hasta 20 resultados. Excluye
 * los productos de `excluir` (los que ya están en otra línea), salvo el que esta línea ya eligió (`producto`).
 * El valor del control es el id del producto; `productoElegido` entrega el producto completo (con su unidad).
 */
@Component({
  selector: 'app-buscador-producto',
  imports: [ComboboxComponent, ReactiveFormsModule],
  template: `
    <app-combobox
      [formControl]="control()"
      [label]="label()"
      hint="Escriba al menos 2 letras del código o del nombre"
      appearance="outline"
      [options]="opciones()"
      [displayWith]="nombre"
      [valueWith]="id"
      [busquedaExterna]="true"
      (textoEscrito)="escribir($event)"
      (opcionElegida)="productoElegido.emit($event)"
    />
  `,
})
export class BuscadorProductoComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productos = inject(ProductoService);
  private readonly busqueda = new Subject<string>();

  readonly control = input.required<FormControl<number | null>>();
  readonly label = input('Producto');
  /** El producto que esta línea ya eligió: siempre entre las opciones. */
  readonly producto = input<Producto | null>(null);
  /** Ids de los productos que ya están en el documento. */
  readonly excluir = input<readonly number[]>([]);
  readonly productoElegido = output<Producto | null>();

  private readonly encontrados = signal<Producto[]>([]);
  protected readonly opciones = computed(() => {
    const usados = new Set(this.excluir());
    const propio = this.producto();
    const libres = this.encontrados().filter((p) => !usados.has(p.idProducto));
    return propio ? [propio, ...libres] : libres;
  });

  protected readonly nombre = (p: Producto): string =>
    `${p.codigo} · ${p.nombre}`;
  protected readonly id = (p: Producto): unknown => p.idProducto;

  ngOnInit(): void {
    this.busqueda
      .pipe(
        debounceTime(ESPERA_BUSQUEDA_MS),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((texto) => void this.buscar(texto));
  }

  /** Lo que se escribe en el campo: busca tras la espera. */
  escribir(texto: string): void {
    this.busqueda.next(texto);
  }

  private async buscar(texto: string): Promise<void> {
    const q = texto.trim();
    if (q.length < MINIMO_LETRAS) {
      this.encontrados.set([]);
      return;
    }
    try {
      const pagina = await firstValueFrom(
        this.productos.listar({ q, tamano: RESULTADOS_BUSQUEDA }),
      );
      this.encontrados.set(pagina.items);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron buscar los productos');
    }
  }
}

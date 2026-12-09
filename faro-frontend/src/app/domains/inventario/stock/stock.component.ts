import {
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  debounceTime,
  distinctUntilChanged,
  firstValueFrom,
  Subject,
} from 'rxjs';

import { TAMANO_PAGINA } from '@models/http/pagina.model';
import { AvisoService } from '@services/sistema/aviso.service';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { Linea } from '../../catalogo/models/linea.model';
import { LineaService } from '../../catalogo/services/linea.service';
import { StockProducto } from '../models/inventario.model';
import { InventarioService } from '../services/inventario.service';
import { cantidadLegible } from '../../catalogo/utils/producto.util';

export const ESPERA_BUSQUEDA_MS = 300;
/** Tope del backend por página: las líneas activas se piden de una vez. */
const LINEAS_MAXIMAS = 100;

/**
 * Stock valorado (V3a, `/inventario`, módulo `inventario`): lista paginada en el servidor con búsqueda por
 * código o nombre, filtro por línea y «Solo bajo el mínimo». Costo promedio, valor y el valor total del filtro
 * solo aparecen si el backend los envía (`inventario.ver_costos`, decisión 100). El aviso de mínimo lo calcula
 * el backend (`bajoMinimo`); aquí solo se muestra, con ícono y texto.
 */
@Component({
  selector: 'app-stock',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTableModule,
    MatTooltipModule,
    MonedaPipe,
    RouterLink,
  ],
  templateUrl: './stock.component.html',
  styleUrl: './stock.component.scss',
})
export class StockComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly lineasServicio = inject(LineaService);
  private readonly servicio = inject(InventarioService);
  private readonly escrito = new Subject<string>();

  protected readonly tamano = TAMANO_PAGINA;
  protected readonly items = signal<StockProducto[]>([]);
  protected readonly total = signal(0);
  protected readonly pagina = signal(1);
  protected readonly totalValor = signal<string | undefined>(undefined);
  protected readonly q = signal('');
  protected readonly idLinea = signal<number | null>(null);
  protected readonly soloBajoMinimo = signal(false);
  protected readonly cargando = signal(false);
  protected readonly lineas = signal<Linea[]>([]);

  protected readonly bajoMinimoEnPagina = computed(
    () => this.items().filter((i) => i.bajoMinimo).length,
  );
  /** Costo y valor: la columna se pinta solo si el backend los envió. */
  protected readonly hayCostos = computed(() =>
    this.items().some(
      (i) => i.costoPromedio !== undefined || i.valor !== undefined,
    ),
  );
  protected readonly columnas = computed(() => [
    'codigo',
    'nombre',
    'linea',
    'stock',
    'minimo',
    'estado',
    ...(this.hayCostos() ? ['costo', 'valor'] : []),
    'acciones',
  ]);

  protected readonly cantidad = cantidadLegible;

  ngOnInit(): void {
    this.escrito
      .pipe(
        debounceTime(ESPERA_BUSQUEDA_MS),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((texto) => {
        this.q.set(texto.trim());
        this.pagina.set(1);
        void this.cargar();
      });
    void this.cargar();
    // El filtro por línea es una ayuda: si el rol no puede ver líneas, simplemente no aparece.
    void this.cargarLineas();
  }

  protected buscar(texto: string): void {
    this.escrito.next(texto);
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      const respuesta = await firstValueFrom(
        this.servicio.stock({
          q: this.q(),
          idLinea: this.idLinea() ?? undefined,
          soloBajoMinimo: this.soloBajoMinimo() || undefined,
          pagina: this.pagina(),
          tamano: this.tamano,
        }),
      );
      this.items.set(respuesta.items);
      this.total.set(respuesta.total);
      this.totalValor.set(respuesta.totalValor);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo cargar el inventario');
    } finally {
      this.cargando.set(false);
    }
  }

  private async cargarLineas(): Promise<void> {
    try {
      const pagina = await firstValueFrom(
        this.lineasServicio.listar({ tamano: LINEAS_MAXIMAS }),
      );
      this.lineas.set(pagina.items);
    } catch {
      this.lineas.set([]);
    }
  }

  protected filtrarPorLinea(id: number | null): void {
    this.idLinea.set(id);
    this.pagina.set(1);
    void this.cargar();
  }

  protected alternarBajoMinimo(solo: boolean): void {
    this.soloBajoMinimo.set(solo);
    this.pagina.set(1);
    void this.cargar();
  }

  protected cambiarPagina(evento: PageEvent): void {
    this.pagina.set(evento.pageIndex + 1);
    void this.cargar();
  }
}

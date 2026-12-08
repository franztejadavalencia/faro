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
import { MatDialog } from '@angular/material/dialog';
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
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { MODULOS } from '@shared/constants/modulos';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { Linea } from '../models/linea.model';
import { Producto } from '../models/producto.model';
import { LineaService } from '../services/linea.service';
import { ProductoService } from '../services/producto.service';
import { cantidadLegible, nombreDeUnidad } from '../utils/producto.util';
import {
  ProductoFormData,
  ProductoFormDialogComponent,
} from './producto-form-dialog.component';

export const ESPERA_BUSQUEDA_MS = 300;
/** Tope del backend por página: las líneas activas se piden de una vez. */
const LINEAS_MAXIMAS = 100;

/**
 * Productos del catálogo (V2a, `/productos`, módulo `productos`): lista paginada en el servidor con búsqueda
 * por código o nombre, filtro por línea y conmutador de desactivados. Costo promedio y valor solo aparecen si
 * el backend los envía (`productos.ver_costos`, decisiones 100 y 197). El stock es de solo lectura (nace con V3).
 */
@Component({
  selector: 'app-productos',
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
  templateUrl: './productos.component.html',
  styleUrl: './productos.component.scss',
})
export class ProductosComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly lineasServicio = inject(LineaService);
  private readonly servicio = inject(ProductoService);
  private readonly session = inject(SessionService);
  private readonly escrito = new Subject<string>();

  protected readonly tamano = TAMANO_PAGINA;
  protected readonly productos = signal<Producto[]>([]);
  protected readonly total = signal(0);
  protected readonly pagina = signal(1);
  protected readonly q = signal('');
  protected readonly idLinea = signal<number | null>(null);
  protected readonly verInactivos = signal(false);
  protected readonly cargando = signal(false);
  protected readonly lineas = signal<Linea[]>([]);
  /** Se intentó crear sin ninguna línea activa. */
  protected readonly sinLineas = signal(false);

  protected readonly puedeCrear = computed(() =>
    this.session.puedeCrear(MODULOS.PRODUCTOS),
  );
  protected readonly puedeEditar = computed(() =>
    this.session.puedeEditar(MODULOS.PRODUCTOS),
  );
  protected readonly puedeEliminar = computed(() =>
    this.session.puedeEliminar(MODULOS.PRODUCTOS),
  );

  /** Costo y valor: la columna se pinta solo si el backend los envió (sin `ver_costos` se omiten). */
  protected readonly hayCostos = computed(() =>
    this.productos().some(
      (p) => p.costoPromedio !== undefined || p.valor !== undefined,
    ),
  );
  protected readonly columnas = computed(() => [
    'codigo',
    'nombre',
    'linea',
    'unidad',
    'precio',
    'stock',
    ...(this.hayCostos() ? ['costo', 'valor'] : []),
    'estado',
    'acciones',
  ]);

  protected readonly unidad = nombreDeUnidad;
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
    void this.cargarLineas(false);
  }

  protected buscar(texto: string): void {
    this.escrito.next(texto);
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      const pagina = await firstValueFrom(
        this.servicio.listar({
          q: this.q(),
          idLinea: this.idLinea() ?? undefined,
          incluirInactivos: this.verInactivos() || undefined,
          pagina: this.pagina(),
          tamano: this.tamano,
        }),
      );
      this.productos.set(pagina.items);
      this.total.set(pagina.total);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron cargar los productos');
    } finally {
      this.cargando.set(false);
    }
  }

  private async cargarLineas(avisar: boolean): Promise<boolean> {
    try {
      const pagina = await firstValueFrom(
        this.lineasServicio.listar({ tamano: LINEAS_MAXIMAS }),
      );
      this.lineas.set(pagina.items);
      return true;
    } catch (error) {
      if (avisar)
        this.aviso.errorApi(error, 'No se pudieron cargar las líneas');
      return false;
    }
  }

  protected filtrarPorLinea(id: number | null): void {
    this.idLinea.set(id);
    this.pagina.set(1);
    void this.cargar();
  }

  protected alternarInactivos(ver: boolean): void {
    this.verInactivos.set(ver);
    this.pagina.set(1);
    void this.cargar();
  }

  protected cambiarPagina(evento: PageEvent): void {
    this.pagina.set(evento.pageIndex + 1);
    void this.cargar();
  }

  protected async nuevo(): Promise<void> {
    this.sinLineas.set(false);
    if (!(await this.cargarLineas(true))) return;
    if (this.lineas().length === 0) {
      this.sinLineas.set(true);
      return;
    }
    this.abrirForm({ lineas: this.lineas() });
  }

  protected async editar(producto: Producto): Promise<void> {
    this.sinLineas.set(false);
    if (!(await this.cargarLineas(true))) return;
    this.abrirForm({ producto, lineas: this.lineas() });
  }

  protected async desactivar(producto: Producto): Promise<void> {
    const acepta = await this.confirmacion.confirmar({
      titulo: 'Desactivar producto',
      mensaje:
        `¿Desactivar «${producto.nombre}»? Ya no se podrá vender ni comprar. ` +
        'Su historial no se toca y puede reactivarlo cuando quiera.',
      textoAceptar: 'Desactivar',
      peligro: true,
    });
    if (!acepta) return;
    try {
      await firstValueFrom(this.servicio.desactivar(producto.idProducto));
      this.aviso.exito('Producto desactivado.');
      await this.cargar();
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo desactivar el producto');
    }
  }

  protected async reactivar(producto: Producto): Promise<void> {
    try {
      await firstValueFrom(this.servicio.reactivar(producto.idProducto));
      this.aviso.exito('Producto reactivado.');
      await this.cargar();
    } catch (error) {
      // 409: el código ya lo usa otro activo o su línea está desactivada.
      this.aviso.errorApi(error, 'No se pudo reactivar el producto');
    }
  }

  private abrirForm(data: ProductoFormData): void {
    const ref = this.dialog.open<
      ProductoFormDialogComponent,
      ProductoFormData,
      Producto
    >(ProductoFormDialogComponent, {
      data,
      width: 'min(560px, 94vw)',
      disableClose: true,
    });
    ref.afterClosed().subscribe((producto) => {
      if (producto) void this.cargar();
    });
  }
}

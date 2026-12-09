import {
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  FormControl,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { format, isValid, parseISO } from 'date-fns';
import { debounceTime, firstValueFrom, Subject } from 'rxjs';

import { ConDatosSinEnviar } from '@core/guards/cambios-sin-enviar.guard';
import { leerErrorApi } from '@core/utils/aviso.util';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ComboboxComponent } from '@shared/components/combobox/combobox.component';
import { MODULOS } from '@shared/constants/modulos';
import { FormatoFechaPipe } from '@shared/pipes/formato-fecha.pipe';
import { Producto } from '../../../catalogo/models/producto.model';
import { ProductoService } from '../../../catalogo/services/producto.service';
import {
  cantidadLegible,
  esCantidadValida,
  esEntero,
  nombreDeUnidad,
  normalizarNumero,
} from '../../../catalogo/utils/producto.util';
import { NegocioService } from '../../../negocio/services/negocio.service';
import { LineaAjusteNueva, TipoAjuste } from '../../models/ajuste.model';
import { AjusteInventarioService } from '../../services/ajuste-inventario.service';
import { InventarioService } from '../../services/inventario.service';
import {
  esCostoValido,
  hoyEnNegocio,
  MAX_LINEAS_AJUSTE,
  mensajeDeProducto,
  MOTIVO_INICIAL,
  MOTIVO_MAXIMO,
  TIPOS_ELEGIBLES,
  usoDelCosto,
} from '../../utils/ajuste.util';

export const ESPERA_BUSQUEDA_MS = 300;
/** Resultados por búsqueda de producto en una línea. */
const RESULTADOS_BUSQUEDA = 20;
const MINIMO_LETRAS = 2;
/** Tope de `GET /inventario/stock` por página: alcanza para ubicar un código. */
const TOPE_STOCK = 100;

/** Una línea del formulario. El texto de cantidad y costo se guarda tal cual, sin convertir a número. */
interface LineaForm {
  clave: number;
  control: FormControl<number | null>;
  producto: Producto | null;
  /** Resultado de la última búsqueda en el servidor. */
  encontrados: Producto[];
  cantidad: string;
  costo: string;
  /** Stock actual de referencia (solo en el conteo y con `inventario.ver`). */
  stock: string | null;
  /** Texto del backend que nombra a este producto. */
  error: string | null;
}

interface ErroresLinea {
  producto?: string;
  cantidad?: string;
  costo?: string;
}

const deIso = (texto: string): Date | null => {
  const fecha = parseISO(texto);
  return isValid(fecha) ? fecha : null;
};
const esCero = (texto: string): boolean =>
  /^0+(\.0+)?$/.test(normalizarNumero(texto));

/**
 * Nuevo ajuste e inventario inicial (V3b, `/ajustes-inventario/nuevo`, con `?tipo=INICIAL` para el inicial):
 * tipo, fecha, motivo y una tabla de líneas con un buscador de producto en el servidor por línea. Un producto
 * va una sola vez (el buscador excluye los ya agregados). En el conteo la cantidad es la **contada** y se
 * muestra el stock actual si el rol puede verlo; la diferencia la calcula el backend (decisión 199). El
 * inicial no lleva fecha editable (la de inicio del negocio) y exige el costo de cada línea.
 *
 * Los ajustes no tienen `claveEnvio` (V3, A1): «Registrar» se deshabilita mientras envía y, si no hay
 * respuesta, el formulario se conserva y se avisa que no se sabe si se registró. El texto del 400 va en el
 * aviso y marca las líneas que nombra.
 */
@Component({
  selector: 'app-ajuste-form',
  imports: [
    ComboboxComponent,
    FormatoFechaPipe,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './ajuste-form.component.html',
  styleUrl: './ajuste-form.component.scss',
})
export class AjusteFormComponent implements OnInit, ConDatosSinEnviar {
  private readonly aviso = inject(AvisoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly inventario = inject(InventarioService);
  private readonly negocio = inject(NegocioService);
  private readonly productos = inject(ProductoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly servicio = inject(AjusteInventarioService);
  private readonly session = inject(SessionService);
  private readonly busqueda = new Subject<{ clave: number; texto: string }>();
  private siguienteClave = 1;
  private motivoPorDefecto = '';

  protected readonly maxLineas = MAX_LINEAS_AJUSTE;
  protected readonly motivoMaximo = MOTIVO_MAXIMO;
  protected readonly tipos = TIPOS_ELEGIBLES;

  /** `?tipo=INICIAL`: el mismo formulario con la fecha de inicio y el costo obligatorio. */
  protected readonly esInicial = signal(false);
  protected readonly tipo = signal<TipoAjuste>('MERMA');
  protected readonly lineas = signal<LineaForm[]>([]);
  protected readonly enviando = signal(false);
  protected readonly intentado = signal(false);
  protected readonly guardado = signal(false);
  /** Día 1 del mes de inicio; solo si el rol puede ver el negocio (`negocio.ver`, A2). */
  protected readonly fechaInicio = signal<string | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    fecha: [null as Date | null, Validators.required],
    motivo: ['', [Validators.required, Validators.maxLength(MOTIVO_MAXIMO)]],
  });

  protected readonly puedeVerNegocio = computed(() =>
    this.session.puedeVer(MODULOS.NEGOCIO),
  );
  protected readonly usoCosto = computed(() => usoDelCosto(this.tipo()));
  protected readonly esConteo = computed(() => this.tipo() === 'CONTEO');
  /** La columna de stock actual se pinta solo si el rol lo puede leer (`inventario.ver`, A2). */
  protected readonly mostrarStock = computed(
    () => this.esConteo() && this.session.puedeVer(MODULOS.INVENTARIO),
  );
  protected readonly cantidadLineas = computed(() => this.lineas().length);
  protected readonly llegoAlTope = computed(
    () => this.cantidadLineas() >= MAX_LINEAS_AJUSTE,
  );

  /** Las opciones de cada línea: lo encontrado sin los productos que ya están en otra línea. */
  protected readonly opciones = computed(() => {
    const lineas = this.lineas();
    const usados = new Set(
      lineas.flatMap((l) => (l.producto ? [l.producto.idProducto] : [])),
    );
    const porLinea = new Map<number, Producto[]>();
    for (const l of lineas) {
      const libres = l.encontrados.filter((p) => !usados.has(p.idProducto));
      porLinea.set(l.clave, l.producto ? [l.producto, ...libres] : libres);
    }
    return porLinea;
  });

  protected readonly errores = computed(() => {
    const porLinea = new Map<number, ErroresLinea>();
    for (const l of this.lineas()) {
      porLinea.set(l.clave, this.erroresDe(l));
    }
    return porLinea;
  });

  /** No es una señal: el estado del formulario reactivo no lo es; se consulta al enviar. */
  protected hayErrores(): boolean {
    return (
      this.form.invalid ||
      this.lineas().length === 0 ||
      Array.from(this.errores().values()).some(
        (e) => !!(e.producto || e.cantidad || e.costo),
      )
    );
  }

  protected readonly nombreProducto = (p: Producto): string =>
    `${p.codigo} · ${p.nombre}`;
  protected readonly idProducto = (p: Producto): unknown => p.idProducto;
  protected readonly unidad = (p: Producto | null): string =>
    p ? nombreDeUnidad(p.unidad) : '';
  protected readonly cantidadDe = cantidadLegible;

  ngOnInit(): void {
    const inicial = this.route.snapshot.queryParamMap.get('tipo') === 'INICIAL';
    this.esInicial.set(inicial);
    if (inicial) {
      this.tipo.set('INICIAL');
      this.form.controls.motivo.setValue(MOTIVO_INICIAL);
      this.form.controls.fecha.clearValidators();
      this.form.controls.fecha.updateValueAndValidity();
      void this.cargarFechaInicio();
    } else {
      this.form.controls.fecha.setValue(deIso(hoyEnNegocio()));
    }
    this.motivoPorDefecto = this.form.controls.motivo.value;
    this.agregarLinea();

    this.busqueda
      .pipe(
        debounceTime(ESPERA_BUSQUEDA_MS),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ clave, texto }) => void this.buscarProductos(clave, texto));
  }

  haySinEnviar(): boolean {
    if (this.guardado()) return false;
    return (
      this.lineas().some((l) => !!(l.producto || l.cantidad || l.costo)) ||
      this.form.controls.motivo.value.trim() !== this.motivoPorDefecto
    );
  }

  protected cambiarTipo(tipo: TipoAjuste): void {
    this.tipo.set(tipo);
    this.lineas.update((ls) => ls.map((l) => ({ ...l, error: null })));
    if (tipo === 'CONTEO') {
      for (const l of this.lineas()) void this.cargarStock(l.clave);
    }
  }

  protected agregarLinea(): void {
    if (this.llegoAlTope()) return;
    this.lineas.update((ls) => [
      ...ls,
      {
        clave: this.siguienteClave++,
        control: new FormControl<number | null>(null),
        producto: null,
        encontrados: [],
        cantidad: '',
        costo: '',
        stock: null,
        error: null,
      },
    ]);
  }

  protected quitarLinea(clave: number): void {
    this.lineas.update((ls) => ls.filter((l) => l.clave !== clave));
    if (this.lineas().length === 0) this.agregarLinea();
  }

  protected escribirProducto(clave: number, texto: string): void {
    this.busqueda.next({ clave, texto });
  }

  protected elegirProducto(clave: number, producto: Producto | null): void {
    this.cambiar(clave, { producto, stock: null, error: null });
    if (producto && this.mostrarStock()) void this.cargarStock(clave);
  }

  protected escribirCantidad(clave: number, cantidad: string): void {
    this.cambiar(clave, { cantidad, error: null });
  }

  protected escribirCosto(clave: number, costo: string): void {
    this.cambiar(clave, { costo, error: null });
  }

  protected async registrar(): Promise<void> {
    if (this.enviando()) return;
    this.intentado.set(true);
    this.form.markAllAsTouched();
    if (this.hayErrores()) {
      this.aviso.error('Revise el formulario: hay datos sin completar.');
      return;
    }
    this.enviando.set(true);
    this.lineas.update((ls) => ls.map((l) => ({ ...l, error: null })));
    try {
      const ajuste = await firstValueFrom(this.servicio.crear(this.datos()));
      this.guardado.set(true);
      this.aviso.exito(this.textoExito(ajuste.lineas.length));
      await this.router.navigate([
        '/ajustes-inventario',
        ajuste.idAjusteInventario,
      ]);
    } catch (error) {
      const leido = leerErrorApi(error);
      if (leido.sinConexion) {
        // Sin `claveEnvio` no se puede reintentar a ciegas (A1): el formulario se conserva.
        this.aviso.error(
          'No sabemos si se registró: revise la lista de ajustes antes de volver a enviarlo.',
        );
      } else {
        this.aviso.errorApi(error, 'No se pudo registrar el ajuste');
        this.marcarLineas(leido.mensajes);
      }
    } finally {
      this.enviando.set(false);
    }
  }

  private textoExito(lineas: number): string {
    const s = lineas === 1 ? '' : 's';
    if (this.tipo() === 'INICIAL') {
      return `Inventario inicial cargado: ${lineas} producto${s}.`;
    }
    if (this.tipo() === 'CONTEO') {
      return `Conteo registrado: ${lineas} línea${s} con diferencia.`;
    }
    return 'Ajuste registrado.';
  }

  private datos() {
    const tipo = this.tipo();
    const uso = this.usoCosto();
    const lineas: LineaAjusteNueva[] = this.lineas().map((l) => {
      const costo = l.costo.trim();
      return {
        idProducto: l.producto!.idProducto,
        cantidad: normalizarNumero(l.cantidad),
        ...(uso !== 'ninguno' && costo
          ? { costoUnitario: normalizarNumero(costo) }
          : {}),
      };
    });
    const { fecha, motivo } = this.form.getRawValue();
    return {
      tipo,
      ...(tipo === 'INICIAL' || !fecha
        ? {}
        : { fecha: format(fecha, 'yyyy-MM-dd') }),
      motivo: motivo.trim(),
      lineas,
    };
  }

  /** Marca con el texto del backend las líneas cuyo producto nombra algún mensaje. */
  private marcarLineas(mensajes: readonly string[]): void {
    this.lineas.update((ls) =>
      ls.map((l) => ({
        ...l,
        error: l.producto
          ? mensajeDeProducto(mensajes, l.producto.nombre)
          : null,
      })),
    );
  }

  private erroresDe(l: LineaForm): ErroresLinea {
    const e: ErroresLinea = {};
    if (!l.producto) {
      e.producto = 'Elija un producto.';
    }
    if (!l.cantidad.trim()) {
      e.cantidad = this.esConteo()
        ? 'Indique la cantidad contada.'
        : 'Indique la cantidad.';
    } else if (!esCantidadValida(l.cantidad)) {
      e.cantidad = 'Use un número con hasta 3 decimales.';
    } else if (l.producto?.unidad === 'UNIDAD' && !esEntero(l.cantidad)) {
      e.cantidad = 'Se cuenta por unidad: debe ser un número entero.';
    } else if (!this.esConteo() && esCero(l.cantidad)) {
      e.cantidad = 'Debe ser mayor que 0.';
    }
    const uso = this.usoCosto();
    const costo = l.costo.trim();
    if (uso === 'obligatorio' && !costo) {
      e.costo = 'Indique el costo unitario.';
    } else if (uso !== 'ninguno' && costo && !esCostoValido(costo)) {
      e.costo = 'Use un número con hasta 4 decimales.';
    }
    return e;
  }

  private cambiar(clave: number, cambios: Partial<LineaForm>): void {
    this.lineas.update((ls) =>
      ls.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)),
    );
  }

  private async buscarProductos(clave: number, texto: string): Promise<void> {
    const q = texto.trim();
    if (q.length < MINIMO_LETRAS) {
      this.cambiar(clave, { encontrados: [] });
      return;
    }
    try {
      const pagina = await firstValueFrom(
        this.productos.listar({ q, tamano: RESULTADOS_BUSQUEDA }),
      );
      this.cambiar(clave, { encontrados: pagina.items });
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron buscar los productos');
    }
  }

  /** Solo con `inventario.ver`: sin él no se pide nada que dé 403 (A2). */
  private async cargarStock(clave: number): Promise<void> {
    if (!this.mostrarStock()) return;
    const producto = this.lineas().find((l) => l.clave === clave)?.producto;
    if (!producto) return;
    try {
      const respuesta = await firstValueFrom(
        this.inventario.stock({ q: producto.codigo, tamano: TOPE_STOCK }),
      );
      const fila = respuesta.items.find(
        (i) => i.idProducto === producto.idProducto,
      );
      this.cambiar(clave, { stock: fila?.stock ?? null });
    } catch {
      // Es solo una ayuda: el conteo se registra igual.
      this.cambiar(clave, { stock: null });
    }
  }

  /** Solo con `negocio.ver`: sin él se muestra el texto sin la fecha (A2). */
  private async cargarFechaInicio(): Promise<void> {
    if (!this.puedeVerNegocio()) return;
    try {
      const negocio = await firstValueFrom(this.negocio.obtener());
      this.fechaInicio.set(negocio.fechaInicio);
    } catch {
      this.fechaInicio.set(null);
    }
  }
}

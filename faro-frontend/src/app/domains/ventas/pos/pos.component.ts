import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  HostListener,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  catchError,
  firstValueFrom,
  map,
  of,
  Subject,
  switchMap,
  timer,
} from 'rxjs';

import { ConDatosSinEnviar } from '@core/guards/cambios-sin-enviar.guard';
import { leerErrorApi } from '@core/utils/aviso.util';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { MODULOS } from '@shared/constants/modulos';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { nuevaClaveEnvio } from '@shared/utils/clave-envio.util';
import { Producto, UnidadProducto } from '../../catalogo/models/producto.model';
import { ProductoService } from '../../catalogo/services/producto.service';
import {
  cantidadLegible,
  esCantidadValida,
  esEntero,
  nombreDeUnidad,
  normalizarNumero,
} from '../../catalogo/utils/producto.util';
import { CrearVentaPos, MedioPago } from '../models/pos.model';
import { PosService } from '../services/pos.service';
import {
  centavosATexto,
  importeDeLinea,
  restarUno,
  sinStock,
  sumarUno,
  superaStock,
  totalDelCarrito,
  vuelto,
} from '../utils/carrito.util';

export const ESPERA_BUSQUEDA_MS = 300;
const RESULTADOS_BUSQUEDA = 20;
const MINIMO_LETRAS = 2;

/** Una línea del carrito. Cantidad y precio son texto con su escala, sin convertir a número. */
interface LineaCarrito {
  idProducto: number;
  codigo: string;
  nombre: string;
  unidad: UnidadProducto;
  precio: string;
  /** El stock que mostró la búsqueda: solo informa, el backend decide. */
  stock: string;
  cantidad: string;
  /** Texto del backend que nombra a este producto. */
  error: string | null;
}

/** Lo que entra a la búsqueda: lo escrito, si espera los 300 ms y si al llegar la respuesta debe agregar. */
interface Entrada {
  texto: string;
  inmediato: boolean;
  agregar: boolean;
}

const esCero = (texto: string): boolean =>
  /^0+(\.0+)?$/.test(normalizarNumero(texto));

/**
 * Punto de venta (V5, `/pos`, módulo `pos`): buscar, carrito y cobro. Buscar y agregar es **una** interacción
 * (escribir y Enter, o tocar el resultado) y ajustar la cantidad otra; el cobro, un clic. El precio, la fecha y el
 * vendedor los pone el servidor (decisión 206): solo viajan producto, cantidad y medio de pago.
 *
 * **Búsqueda y lector de código de barras (A1)**: un lector escribe el código y pulsa Enter antes de los 300 ms
 * de espera. Enter con texto pendiente cancela la espera y consulta de inmediato; agrega solo si la respuesta trae
 * un producto de **código exacto** o un único resultado. Una sola cadena con `switchMap` descarta cualquier
 * respuesta de una consulta anterior, así que ningún resultado viejo agrega un producto equivocado y un segundo
 * Enter no agrega dos veces.
 *
 * **Total y vuelto**: aritmética en enteros con la regla del backend (`carrito.util.ts`); el total oficial es el
 * del comprobante. **`claveEnvio`** (decisiones 119 y 209): un UUID por venta, el mismo en todo reintento y nuevo
 * tras cada venta guardada. Como el backend devuelve la **primera** venta y no compara el carrito, tras un envío
 * **sin respuesta** el carrito queda de solo lectura con «Reenviar» y «Salir»; un 400 lo vuelve editable.
 */
@Component({
  selector: 'app-pos',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule,
    MonedaPipe,
    RouterLink,
  ],
  templateUrl: './pos.component.html',
  styleUrl: './pos.component.scss',
})
export class PosComponent implements OnInit, ConDatosSinEnviar {
  private readonly aviso = inject(AvisoService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pos = inject(PosService);
  private readonly productos = inject(ProductoService);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly entrada = new Subject<Entrada>();
  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('buscador');
  /** El cuerpo de un envío sin respuesta, para reenviarlo idéntico. */
  private cuerpoPendiente: CrearVentaPos | null = null;
  /** Un UUID por venta: el mismo en todo reintento; se renueva tras cada venta guardada. */
  private claveEnvio = nuevaClaveEnvio();

  protected readonly busqueda = signal('');
  protected readonly resultados = signal<Producto[]>([]);
  protected readonly buscando = signal(false);
  protected readonly indiceActivo = signal(-1);
  protected readonly lineas = signal<LineaCarrito[]>([]);
  protected readonly medio = signal<MedioPago>('EFECTIVO');
  protected readonly recibido = signal('');
  protected readonly enviando = signal(false);
  protected readonly intentado = signal(false);
  /** Tras un envío sin respuesta: solo lectura, con «Reenviar» y «Salir». */
  protected readonly bloqueado = signal(false);

  protected readonly puedeCrear = computed(() =>
    this.session.puedeCrear(MODULOS.POS),
  );
  /** El POS busca en el catálogo: sin `productos.ver` no se pide nada que dé 403. */
  protected readonly puedeBuscar = computed(() =>
    this.session.puedeVer(MODULOS.PRODUCTOS),
  );
  protected readonly total = computed(() =>
    totalDelCarrito(
      this.lineas().map((l) => ({ cantidad: l.cantidad, precio: l.precio })),
    ),
  );
  protected readonly errores = computed(() => {
    const porLinea = new Map<number, string>();
    for (const l of this.lineas()) {
      const e = this.errorDeCantidad(l);
      if (e) porLinea.set(l.idProducto, e);
    }
    return porLinea;
  });
  protected readonly vueltoDe = computed(() =>
    this.medio() === 'EFECTIVO' && this.recibido().trim()
      ? vuelto(this.recibido(), this.total())
      : null,
  );
  protected readonly cantidadDeProductos = computed(() => this.lineas().length);

  protected readonly unidad = nombreDeUnidad;
  protected readonly cantidadLegible = cantidadLegible;
  protected readonly minimoLetras = MINIMO_LETRAS;

  constructor() {
    afterNextRender(() => this.enfocar());
  }

  ngOnInit(): void {
    if (!this.puedeBuscar()) return;
    this.entrada
      .pipe(
        // Escribir espera 300 ms; Enter no espera y, al llegar otra entrada, cancela la espera y la consulta
        // anteriores: ninguna respuesta vieja llega al `subscribe`.
        switchMap((e) =>
          e.inmediato ? of(e) : timer(ESPERA_BUSQUEDA_MS).pipe(map(() => e)),
        ),
        switchMap((e) => {
          const q = e.texto.trim();
          if (q.length < MINIMO_LETRAS) {
            return of({ e, items: [] as Producto[] });
          }
          this.buscando.set(true);
          return this.productos.listar({ q, tamano: RESULTADOS_BUSQUEDA }).pipe(
            map((pagina) => ({ e, items: pagina.items })),
            catchError((error) => {
              this.aviso.errorApi(error, 'No se pudieron buscar los productos');
              return of({ e, items: [] as Producto[] });
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ e, items }) => {
        this.buscando.set(false);
        this.resultados.set(items);
        this.indiceActivo.set(-1);
        if (e.agregar) this.resolverEnter(e.texto, items);
      });
  }

  haySinEnviar(): boolean {
    return this.lineas().length > 0;
  }

  /** Recargar o cerrar la pestaña con un carrito lleno pide confirmación (decisión 128). */
  @HostListener('window:beforeunload', ['$event'])
  protected alCerrarPestana(evento: BeforeUnloadEvent): void {
    if (!this.haySinEnviar()) return;
    evento.preventDefault();
    evento.returnValue = '';
  }

  protected alEscribir(texto: string): void {
    this.busqueda.set(texto);
    this.indiceActivo.set(-1);
    if (texto.trim().length < MINIMO_LETRAS) this.resultados.set([]);
    this.entrada.next({ texto, inmediato: false, agregar: false });
  }

  protected alEnter(evento: Event): void {
    evento.preventDefault();
    if (this.bloqueado()) return;
    const activo = this.resultados()[this.indiceActivo()];
    if (activo) {
      this.agregar(activo);
      return;
    }
    const texto = this.busqueda();
    if (texto.trim().length < MINIMO_LETRAS) return;
    this.entrada.next({ texto, inmediato: true, agregar: true });
  }

  protected moverActivo(evento: Event, paso: 1 | -1): void {
    evento.preventDefault();
    const n = this.resultados().length;
    if (n === 0) return;
    this.indiceActivo.update((i) => (i + paso + n) % n);
  }

  /** Código exacto (sin distinguir mayúsculas) o un único resultado: se agrega; si no, queda la lista. */
  private resolverEnter(texto: string, items: readonly Producto[]): void {
    const q = texto.trim().toLowerCase();
    const exacto = items.find((p) => p.codigo.trim().toLowerCase() === q);
    const elegido = exacto ?? (items.length === 1 ? items[0] : null);
    if (elegido) this.agregar(elegido);
  }

  protected agregar(producto: Producto): void {
    if (this.bloqueado()) return;
    this.lineas.update((ls) => {
      const i = ls.findIndex((l) => l.idProducto === producto.idProducto);
      if (i < 0) {
        return [
          ...ls,
          {
            idProducto: producto.idProducto,
            codigo: producto.codigo,
            nombre: producto.nombre,
            unidad: producto.unidad,
            precio: producto.precioVenta,
            stock: producto.stock,
            cantidad: '1',
            error: null,
          },
        ];
      }
      // Ya está: suma 1 (el backend rechaza el producto repetido) y se actualiza el stock mostrado.
      return ls.map((l, j) =>
        j === i
          ? {
              ...l,
              cantidad: sumarUno(l.cantidad) ?? '1',
              stock: producto.stock,
              error: null,
            }
          : l,
      );
    });
    this.busqueda.set('');
    this.resultados.set([]);
    this.indiceActivo.set(-1);
    this.enfocar();
  }

  protected cambiarCantidad(idProducto: number, cantidad: string): void {
    this.cambiar(idProducto, { cantidad, error: null });
  }

  protected masUno(idProducto: number): void {
    const l = this.lineas().find((x) => x.idProducto === idProducto);
    if (!l) return;
    this.cambiar(idProducto, {
      cantidad: sumarUno(l.cantidad) ?? '1',
      error: null,
    });
  }

  protected menosUno(idProducto: number): void {
    const l = this.lineas().find((x) => x.idProducto === idProducto);
    const menos = l ? restarUno(l.cantidad) : null;
    if (menos !== null)
      this.cambiar(idProducto, { cantidad: menos, error: null });
  }

  protected quitar(idProducto: number): void {
    this.lineas.update((ls) => ls.filter((l) => l.idProducto !== idProducto));
    this.enfocar();
  }

  protected async vaciar(): Promise<void> {
    if (this.bloqueado() || this.lineas().length === 0) return;
    const acepta = await this.confirmacion.confirmar({
      titulo: 'Vaciar el carrito',
      mensaje: '¿Quitar todos los productos del carrito?',
      textoAceptar: 'Vaciar',
      peligro: true,
    });
    if (!acepta) return;
    this.lineas.set([]);
    this.recibido.set('');
    this.intentado.set(false);
    this.enfocar();
  }

  protected importe(l: LineaCarrito): string | null {
    const c = importeDeLinea(l.cantidad, l.precio);
    return c === null ? null : centavosATexto(c);
  }

  /** «Sin stock» o «Solo hay N»: avisa con ícono y texto, sin bloquear (el backend decide). */
  protected avisoStock(l: {
    stock: string;
    cantidad: string;
    unidad: UnidadProducto;
  }): string | null {
    if (sinStock(l.stock)) return 'Sin stock';
    if (superaStock(l.cantidad, l.stock)) {
      return `Solo hay ${cantidadLegible(l.stock, l.unidad)}`;
    }
    return null;
  }

  protected async cobrar(): Promise<void> {
    if (this.enviando() || this.bloqueado() || !this.puedeCrear()) return;
    this.intentado.set(true);
    if (this.lineas().length === 0 || this.errores().size > 0) {
      this.aviso.error('Revise el carrito: hay cantidades sin completar.');
      return;
    }
    await this.enviar({
      claveEnvio: this.claveEnvio,
      medioPago: this.medio(),
      lineas: this.lineas().map((l) => ({
        idProducto: l.idProducto,
        cantidad: normalizarNumero(l.cantidad),
      })),
    });
  }

  /** Solo tras un envío sin respuesta: el mismo cuerpo con la misma clave. */
  protected async reenviar(): Promise<void> {
    if (this.enviando() || !this.cuerpoPendiente) return;
    await this.enviar(this.cuerpoPendiente);
  }

  private async enviar(cuerpo: CrearVentaPos): Promise<void> {
    this.enviando.set(true);
    this.lineas.update((ls) => ls.map((l) => ({ ...l, error: null })));
    try {
      const { comprobante, repetida } = await firstValueFrom(
        this.pos.crearVenta(cuerpo),
      );
      this.aviso.exito(
        repetida
          ? `Esta venta ya estaba registrada con el número ${comprobante.numero}.`
          : `Venta ${comprobante.numero} registrada.`,
      );
      // Venta guardada: carrito vacío y clave nueva para la siguiente; sin carrito no hay aviso de salida.
      this.lineas.set([]);
      this.recibido.set('');
      this.intentado.set(false);
      this.bloqueado.set(false);
      this.cuerpoPendiente = null;
      this.claveEnvio = nuevaClaveEnvio();
      await this.router.navigate(['/pos/comprobante', comprobante.idVenta]);
    } catch (error) {
      const leido = leerErrorApi(error);
      if (leido.sinConexion) {
        // Puede haberse guardado: con la misma clave, el backend devuelve la primera venta y no compara el
        // carrito (decisión 209). Se bloquea para que nadie lo cambie creyendo que se guarda el cambio.
        this.cuerpoPendiente = cuerpo;
        this.bloqueado.set(true);
        this.aviso.error(
          'No sabemos si se cobró: vuelva a enviarla; si ya estaba, verá la venta guardada.',
        );
      } else {
        // Un 400 no consume la clave: el carrito vuelve a ser editable con la misma.
        this.cuerpoPendiente = null;
        this.bloqueado.set(false);
        this.aviso.errorApi(error, 'No se pudo registrar la venta');
        this.marcarLineas(leido.mensajes);
      }
    } finally {
      this.enviando.set(false);
    }
  }

  /** Marca con el texto del backend las líneas cuyo producto nombra algún mensaje. */
  private marcarLineas(mensajes: readonly string[]): void {
    this.lineas.update((ls) =>
      ls.map((l) => ({
        ...l,
        error: mensajes.find((m) => m.includes(`«${l.nombre}»`)) ?? null,
      })),
    );
  }

  private errorDeCantidad(l: LineaCarrito): string | null {
    const vacia = !l.cantidad.trim();
    // Mientras escribe, solo se marca lo que ya está mal; lo vacío, al intentar cobrar.
    if (vacia) return this.intentado() ? 'Indique la cantidad.' : null;
    if (!esCantidadValida(l.cantidad)) return 'Hasta 3 decimales.';
    if (l.unidad === 'UNIDAD' && !esEntero(l.cantidad)) {
      return 'Se cuenta por unidad: debe ser entero.';
    }
    if (esCero(l.cantidad)) return 'Debe ser mayor que 0.';
    return null;
  }

  private cambiar(idProducto: number, cambios: Partial<LineaCarrito>): void {
    this.lineas.update((ls) =>
      ls.map((l) => (l.idProducto === idProducto ? { ...l, ...cambios } : l)),
    );
  }

  private enfocar(): void {
    this.campo()?.nativeElement.focus();
  }
}

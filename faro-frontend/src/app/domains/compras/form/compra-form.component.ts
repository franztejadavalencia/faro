import { Component, computed, inject, OnInit, signal } from '@angular/core';
import {
  FormBuilder,
  FormControl,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { format, isValid, parseISO } from 'date-fns';
import { debounceTime, firstValueFrom, Subject } from 'rxjs';

import { ConDatosSinEnviar } from '@core/guards/cambios-sin-enviar.guard';
import { leerErrorApi } from '@core/utils/aviso.util';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DestroyRef } from '@angular/core';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { BuscadorProductoComponent } from '@shared/components/buscador-producto/buscador-producto.component';
import { ComboboxComponent } from '@shared/components/combobox/combobox.component';
import { MODULOS } from '@shared/constants/modulos';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { nuevaClaveEnvio } from '@shared/utils/clave-envio.util';
import { hoyEnNegocio } from '@shared/utils/fecha-negocio.util';
import { sumarImportes } from '@shared/utils/importes.util';
import { MEDIOS_PAGO } from '@shared/utils/medio-pago.util';
import { Producto } from '../../catalogo/models/producto.model';
import { Proveedor } from '../../catalogo/models/proveedor.model';
import { ProveedorService } from '../../catalogo/services/proveedor.service';
import {
  esCantidadValida,
  esEntero,
  esMontoValido,
  nombreDeUnidad,
  normalizarNumero,
} from '../../catalogo/utils/producto.util';
import { CrearCompra, MedioPago } from '../models/compra.model';
import { CompraService } from '../services/compra.service';
import {
  FACTURA_MAXIMA,
  MAX_LINEAS_COMPRA,
  OBSERVACION_MAXIMA,
} from '../utils/compra.util';

export const ESPERA_BUSQUEDA_MS = 300;
const PROVEEDORES_POR_BUSQUEDA = 20;
const MINIMO_LETRAS = 2;

/** Una línea del formulario. Cantidad e importe se guardan como texto, sin convertir a número. */
interface LineaForm {
  clave: number;
  control: FormControl<number | null>;
  producto: Producto | null;
  cantidad: string;
  importe: string;
  /** Texto del backend que nombra a este producto. */
  error: string | null;
}

interface ErroresLinea {
  producto?: string;
  cantidad?: string;
  importe?: string;
}

const deIso = (texto: string): Date | null => {
  const fecha = parseISO(texto);
  return isValid(fecha) ? fecha : null;
};
const esCero = (texto: string): boolean =>
  /^0+(\.0+)?$/.test(normalizarNumero(texto));

/**
 * Nueva compra (V4, `/compras/nueva`): proveedor opcional, fecha, con o sin factura, medio de pago y líneas con
 * **cantidad** e **importe pagado** (decisión 204). El IVA, el neto y el costo los calcula el backend; el «Total
 * pagado» de la pantalla es una suma informativa en centavos enteros para comparar con la factura.
 *
 * **`claveEnvio`** (decisión 212): un UUID por formulario, el mismo en todo reintento. Como el backend devuelve
 * la **primera** compra guardada y no compara el cuerpo (decisión 209), tras un envío **sin respuesta** el
 * formulario queda de solo lectura y solo ofrece «Reenviar» (mismo cuerpo, misma clave) o «Salir»: así nadie cree
 * haber guardado una corrección que no se guardó. Un 400 no consume la clave: el formulario vuelve a ser editable.
 * Un 200 es una compra ya guardada: se va a su detalle con el aviso correspondiente.
 */
@Component({
  selector: 'app-compra-form',
  imports: [
    BuscadorProductoComponent,
    ComboboxComponent,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTooltipModule,
    MonedaPipe,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './compra-form.component.html',
  styleUrl: './compra-form.component.scss',
})
export class CompraFormComponent implements OnInit, ConDatosSinEnviar {
  private readonly aviso = inject(AvisoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly proveedoresServicio = inject(ProveedorService);
  private readonly router = inject(Router);
  private readonly servicio = inject(CompraService);
  private readonly session = inject(SessionService);
  private readonly busquedaProveedor = new Subject<string>();
  private siguienteClave = 1;
  /** El cuerpo de un envío sin respuesta, para reenviarlo idéntico. */
  private cuerpoPendiente: CrearCompra | null = null;

  /** Un UUID por formulario (decisión 212): el mismo en todo reintento; un formulario nuevo trae otro. */
  protected readonly claveEnvio = nuevaClaveEnvio();
  protected readonly maxLineas = MAX_LINEAS_COMPRA;
  protected readonly observacionMaxima = OBSERVACION_MAXIMA;
  protected readonly facturaMaxima = FACTURA_MAXIMA;
  protected readonly medios = MEDIOS_PAGO;

  protected readonly lineas = signal<LineaForm[]>([]);
  protected readonly enviando = signal(false);
  protected readonly intentado = signal(false);
  protected readonly guardado = signal(false);
  /** Tras un envío sin respuesta: solo lectura, con «Reenviar» y «Salir». */
  protected readonly bloqueado = signal(false);
  protected readonly proveedores = signal<Proveedor[]>([]);
  protected readonly proveedorElegido = signal<Proveedor | null>(null);
  protected readonly sinProveedores = signal(false);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    fecha: [null as Date | null, Validators.required],
    idProveedor: new FormControl<number | null>(null),
    conFactura: [false],
    numeroFactura: ['', Validators.maxLength(FACTURA_MAXIMA)],
    medioPago: ['EFECTIVO' as MedioPago],
    observacion: ['', Validators.maxLength(OBSERVACION_MAXIMA)],
  });

  /** Sin `proveedores.ver` el campo no aparece y la compra va sin proveedor (no se pide nada que dé 403). */
  protected readonly puedeVerProveedores = computed(() =>
    this.session.puedeVer(MODULOS.PROVEEDORES),
  );
  protected readonly opcionesProveedor = computed(() => {
    const elegido = this.proveedorElegido();
    const libres = this.proveedores().filter(
      (p) => p.idProveedor !== elegido?.idProveedor,
    );
    return elegido ? [elegido, ...libres] : libres;
  });
  protected readonly cantidadLineas = computed(() => this.lineas().length);
  protected readonly llegoAlTope = computed(
    () => this.cantidadLineas() >= MAX_LINEAS_COMPRA,
  );
  /** Ids de los productos ya elegidos: el buscador de cada línea los excluye. */
  protected readonly usados = computed(() =>
    this.lineas().flatMap((l) => (l.producto ? [l.producto.idProducto] : [])),
  );
  /** Suma informativa de lo escrito; el total oficial lo calcula el backend. */
  protected readonly totalPagado = computed(() =>
    sumarImportes(this.lineas().map((l) => l.importe)),
  );
  protected readonly errores = computed(() => {
    const porLinea = new Map<number, ErroresLinea>();
    for (const l of this.lineas()) porLinea.set(l.clave, this.erroresDe(l));
    return porLinea;
  });

  protected readonly nombreProveedor = (p: Proveedor): string => p.nombre;
  protected readonly idProveedor = (p: Proveedor): unknown => p.idProveedor;
  protected readonly documentoProveedor = (p: Proveedor): string | null =>
    p.documento;
  protected readonly unidad = (p: Producto | null): string =>
    p ? nombreDeUnidad(p.unidad) : '';

  ngOnInit(): void {
    this.form.controls.fecha.setValue(deIso(hoyEnNegocio()));
    this.agregarLinea();
    if (this.puedeVerProveedores()) {
      void this.buscarProveedores('', true);
      this.busquedaProveedor
        .pipe(
          debounceTime(ESPERA_BUSQUEDA_MS),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((texto) => void this.buscarProveedores(texto, false));
    }
  }

  haySinEnviar(): boolean {
    if (this.guardado()) return false;
    const v = this.form.getRawValue();
    return (
      this.lineas().some((l) => !!(l.producto || l.cantidad || l.importe)) ||
      v.idProveedor !== null ||
      !!v.numeroFactura.trim() ||
      !!v.observacion.trim()
    );
  }

  protected escribirProveedor(texto: string): void {
    this.busquedaProveedor.next(texto);
  }

  protected elegirProveedor(proveedor: Proveedor | null): void {
    this.proveedorElegido.set(proveedor);
  }

  /** Apagar «Con factura» borra el número: el backend lo rechaza sin factura. */
  protected alCambiarFactura(conFactura: boolean): void {
    if (!conFactura) this.form.controls.numeroFactura.setValue('');
  }

  protected agregarLinea(): void {
    if (this.llegoAlTope() || this.bloqueado()) return;
    this.lineas.update((ls) => [
      ...ls,
      {
        clave: this.siguienteClave++,
        control: new FormControl<number | null>(null),
        producto: null,
        cantidad: '',
        importe: '',
        error: null,
      },
    ]);
  }

  protected quitarLinea(clave: number): void {
    this.lineas.update((ls) => ls.filter((l) => l.clave !== clave));
    if (this.lineas().length === 0) this.agregarLinea();
  }

  protected elegirProducto(clave: number, producto: Producto | null): void {
    this.cambiar(clave, { producto, error: null });
  }

  protected escribirCantidad(clave: number, cantidad: string): void {
    this.cambiar(clave, { cantidad, error: null });
  }

  protected escribirImporte(clave: number, importe: string): void {
    this.cambiar(clave, { importe, error: null });
  }

  protected async registrar(): Promise<void> {
    if (this.enviando() || this.bloqueado()) return;
    this.intentado.set(true);
    this.form.markAllAsTouched();
    if (this.hayErrores()) {
      this.aviso.error('Revise el formulario: hay datos sin completar.');
      return;
    }
    await this.enviar(this.armar());
  }

  /** Solo tras un envío sin respuesta: el mismo cuerpo con la misma clave. */
  protected async reenviar(): Promise<void> {
    if (this.enviando() || !this.cuerpoPendiente) return;
    await this.enviar(this.cuerpoPendiente);
  }

  /** No es una señal: el estado del formulario reactivo no lo es; se consulta al enviar. */
  private hayErrores(): boolean {
    return (
      this.form.invalid ||
      this.lineas().length === 0 ||
      Array.from(this.errores().values()).some(
        (e) => !!(e.producto || e.cantidad || e.importe),
      )
    );
  }

  private async enviar(cuerpo: CrearCompra): Promise<void> {
    this.enviando.set(true);
    this.lineas.update((ls) => ls.map((l) => ({ ...l, error: null })));
    try {
      const { compra, repetida } = await firstValueFrom(
        this.servicio.crear(cuerpo),
      );
      this.guardado.set(true);
      this.aviso.exito(
        repetida
          ? `Esta compra ya estaba registrada con el número ${compra.numero}.`
          : `Compra ${compra.numero} registrada.`,
      );
      await this.router.navigate(['/compras', compra.idCompra]);
    } catch (error) {
      const leido = leerErrorApi(error);
      if (leido.sinConexion) {
        // Puede haberse guardado: con la misma clave, el backend devuelve la primera compra y no compara el
        // cuerpo (decisión 209). Se bloquea para que nadie corrija creyendo que se guarda la corrección.
        this.cuerpoPendiente = cuerpo;
        this.bloquear(true);
        this.aviso.error(
          'No sabemos si se registró: vuelva a enviarla; si ya estaba, verá la compra guardada.',
        );
      } else {
        // Un 400 no consume la clave: el formulario vuelve a ser editable con la misma.
        this.cuerpoPendiente = null;
        this.bloquear(false);
        this.aviso.errorApi(error, 'No se pudo registrar la compra');
        this.marcarLineas(leido.mensajes);
      }
    } finally {
      this.enviando.set(false);
    }
  }

  private bloquear(bloqueado: boolean): void {
    this.bloqueado.set(bloqueado);
    if (bloqueado) this.form.disable();
    else this.form.enable();
    for (const l of this.lineas()) {
      if (bloqueado) l.control.disable();
      else l.control.enable();
    }
  }

  private armar(): CrearCompra {
    const v = this.form.getRawValue();
    const numeroFactura = v.numeroFactura.trim();
    const observacion = v.observacion.trim();
    return {
      fecha: format(v.fecha as Date, 'yyyy-MM-dd'),
      ...(v.idProveedor !== null ? { idProveedor: v.idProveedor } : {}),
      conFactura: v.conFactura,
      ...(v.conFactura && numeroFactura ? { numeroFactura } : {}),
      medioPago: v.medioPago,
      claveEnvio: this.claveEnvio,
      ...(observacion ? { observacion } : {}),
      lineas: this.lineas().map((l) => ({
        idProducto: (l.producto as Producto).idProducto,
        cantidad: normalizarNumero(l.cantidad),
        importe: normalizarNumero(l.importe),
      })),
    };
  }

  /** Marca con el texto del backend las líneas cuyo producto nombra algún mensaje. */
  private marcarLineas(mensajes: readonly string[]): void {
    this.lineas.update((ls) =>
      ls.map((l) => ({
        ...l,
        error: l.producto
          ? (mensajes.find((m) => m.includes(`«${l.producto!.nombre}»`)) ??
            null)
          : null,
      })),
    );
  }

  private erroresDe(l: LineaForm): ErroresLinea {
    const e: ErroresLinea = {};
    if (!l.producto) e.producto = 'Elija un producto.';
    if (!l.cantidad.trim()) {
      e.cantidad = 'Indique la cantidad.';
    } else if (!esCantidadValida(l.cantidad)) {
      e.cantidad = 'Use un número con hasta 3 decimales.';
    } else if (l.producto?.unidad === 'UNIDAD' && !esEntero(l.cantidad)) {
      e.cantidad = 'Se cuenta por unidad: debe ser un número entero.';
    } else if (esCero(l.cantidad)) {
      e.cantidad = 'Debe ser mayor que 0.';
    }
    if (!l.importe.trim()) {
      e.importe = 'Indique el importe pagado.';
    } else if (!esMontoValido(l.importe)) {
      e.importe = 'Use un número con hasta 2 decimales.';
    }
    return e;
  }

  private cambiar(clave: number, cambios: Partial<LineaForm>): void {
    this.lineas.update((ls) =>
      ls.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)),
    );
  }

  private async buscarProveedores(
    texto: string,
    inicial: boolean,
  ): Promise<void> {
    const q = texto.trim();
    // Una sola letra no se busca; vacío vuelve a la lista de arranque.
    if (q.length > 0 && q.length < MINIMO_LETRAS) return;
    try {
      const pagina = await firstValueFrom(
        this.proveedoresServicio.listar({
          q: q || undefined,
          tamano: PROVEEDORES_POR_BUSQUEDA,
        }),
      );
      this.proveedores.set(pagina.items);
      if (inicial) this.sinProveedores.set(pagina.total === 0);
    } catch (error) {
      // Es solo una ayuda: sin la lista, la compra se registra sin proveedor.
      if (!inicial) {
        this.aviso.errorApi(error, 'No se pudieron buscar los proveedores');
      }
    }
  }
}

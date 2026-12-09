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
import { MatTooltipModule } from '@angular/material/tooltip';
import { format, isValid, parseISO } from 'date-fns';
import { firstValueFrom } from 'rxjs';

import { ConDatosSinEnviar } from '@core/guards/cambios-sin-enviar.guard';
import { leerErrorApi } from '@core/utils/aviso.util';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { BuscadorProductoComponent } from '@shared/components/buscador-producto/buscador-producto.component';
import { ComboboxComponent } from '@shared/components/combobox/combobox.component';
import { MODULOS } from '@shared/constants/modulos';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import { nuevaClaveEnvio } from '@shared/utils/clave-envio.util';
import { hoyEnNegocio } from '@shared/utils/fecha-negocio.util';
import { sumarImportes } from '@shared/utils/importes.util';
import { Producto, UnidadProducto } from '../../catalogo/models/producto.model';
import {
  cantidadLegible,
  esCantidadValida,
  esEntero,
  esMontoValido,
  nombreDeUnidad,
  normalizarNumero,
} from '../../catalogo/utils/producto.util';
import { Usuario } from '../../usuario/models/usuario.model';
import { UsuarioService } from '../../usuario/services/usuario.service';
import { MedioPago } from '../models/pos.model';
import { CrearVentaResumida } from '../models/venta.model';
import { VentaService } from '../services/venta.service';
import {
  nombreDeMedioPagoPos,
  sinStock,
  superaStock,
} from '../utils/carrito.util';
import { MAX_LINEAS_VENTA } from '../utils/venta.util';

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
const aIso = (fecha: Date | null): string | null =>
  fecha && isValid(fecha) ? format(fecha, 'yyyy-MM-dd') : null;
const esCero = (texto: string): boolean =>
  /^0+(\.0+)?$/.test(normalizarNumero(texto));

/**
 * Venta manual resumida (V6, `/ventas/nueva`): fecha, vendedor (con `usuarios.ver`; sin él, quien registra), medio de
 * pago y líneas con **cantidad** e **importe cobrado** (decisión 207). El IVA, el IT, la venta neta y el costo los
 * calcula el backend; el «Total cobrado» de la pantalla es una suma informativa en centavos enteros.
 *
 * **`claveEnvio`** (decisiones 208 y 277): un UUID por formulario, el mismo en todo reintento. El backend devuelve la
 * **primera** venta y no compara el cuerpo (decisión 209), así que tras un envío **sin respuesta** el formulario queda
 * de solo lectura con «Reenviar» y «Salir»; un 400 lo vuelve editable con la misma clave; un 200 es una venta ya
 * guardada y va a su detalle. El stock se avisa sin bloquear (decisión 279): el backend decide; y es el de **hoy**.
 */
@Component({
  selector: 'app-venta-form',
  imports: [
    BuscadorProductoComponent,
    ComboboxComponent,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    MonedaPipe,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './venta-form.component.html',
  styleUrl: './venta-form.component.scss',
})
export class VentaFormComponent implements OnInit, ConDatosSinEnviar {
  private readonly aviso = inject(AvisoService);
  private readonly router = inject(Router);
  private readonly servicio = inject(VentaService);
  private readonly session = inject(SessionService);
  private readonly usuariosServicio = inject(UsuarioService);
  private siguienteClave = 1;
  /** El cuerpo de un envío sin respuesta, para reenviarlo idéntico. */
  private cuerpoPendiente: CrearVentaResumida | null = null;

  /** Un UUID por formulario (decisión 208): el mismo en todo reintento; un formulario nuevo trae otro. */
  protected readonly claveEnvio = nuevaClaveEnvio();
  protected readonly hoy = hoyEnNegocio();
  protected readonly hoyFecha = deIso(this.hoy);
  protected readonly maxLineas = MAX_LINEAS_VENTA;
  protected readonly medios: readonly { codigo: MedioPago; nombre: string }[] =
    [
      { codigo: 'EFECTIVO', nombre: nombreDeMedioPagoPos('EFECTIVO') },
      { codigo: 'BANCO', nombre: nombreDeMedioPagoPos('BANCO') },
    ];

  protected readonly lineas = signal<LineaForm[]>([]);
  protected readonly enviando = signal(false);
  protected readonly intentado = signal(false);
  protected readonly guardado = signal(false);
  /** Tras un envío sin respuesta: solo lectura, con «Reenviar» y «Salir». */
  protected readonly bloqueado = signal(false);
  protected readonly usuarios = signal<Usuario[]>([]);
  /** La fecha elegida, para avisar que una venta de un día pasado ve el stock de hoy. */
  protected readonly fechaElegida = signal<Date | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    fecha: [null as Date | null, Validators.required],
    idUsuario: new FormControl<number | null>(null),
    medioPago: ['EFECTIVO' as MedioPago],
  });

  /** Sin `usuarios.ver` el campo no aparece y la venta va a nombre de quien registra (sin pedir nada que dé 403). */
  protected readonly puedeVerUsuarios = computed(() =>
    this.session.puedeVer(MODULOS.USUARIOS),
  );
  protected readonly esPasada = computed(() => {
    const f = aIso(this.fechaElegida());
    return !!f && f !== this.hoy;
  });
  protected readonly cantidadLineas = computed(() => this.lineas().length);
  protected readonly llegoAlTope = computed(
    () => this.cantidadLineas() >= MAX_LINEAS_VENTA,
  );
  /** Ids de los productos ya elegidos: el buscador de cada línea los excluye. */
  protected readonly usados = computed(() =>
    this.lineas().flatMap((l) => (l.producto ? [l.producto.idProducto] : [])),
  );
  /** Suma informativa de lo escrito; el total oficial lo calcula el backend. */
  protected readonly totalCobrado = computed(() =>
    sumarImportes(this.lineas().map((l) => l.importe)),
  );
  protected readonly errores = computed(() => {
    const porLinea = new Map<number, ErroresLinea>();
    for (const l of this.lineas()) porLinea.set(l.clave, this.erroresDe(l));
    return porLinea;
  });

  protected readonly nombreUsuario = (u: Usuario): string => u.nombre;
  protected readonly idUsuario = (u: Usuario): unknown => u.idUsuario;
  protected readonly loginUsuario = (u: Usuario): string => u.usuario;
  protected readonly unidad = (p: Producto | null): string =>
    p ? nombreDeUnidad(p.unidad) : '';

  ngOnInit(): void {
    this.form.controls.fecha.setValue(this.hoyFecha);
    this.fechaElegida.set(this.hoyFecha);
    this.agregarLinea();
    void this.cargarUsuarios();
  }

  haySinEnviar(): boolean {
    if (this.guardado()) return false;
    return (
      this.lineas().some((l) => !!(l.producto || l.cantidad || l.importe)) ||
      this.form.getRawValue().idUsuario !== null
    );
  }

  protected alElegirFecha(fecha: Date | null): void {
    this.fechaElegida.set(fecha);
  }

  /** «Sin stock» o «Solo hay N»: avisa con ícono y texto, sin bloquear (el backend decide). */
  protected avisoStock(l: LineaForm): string | null {
    const p = l.producto;
    if (!p) return null;
    if (sinStock(p.stock)) return 'Sin stock';
    if (l.cantidad && superaStock(l.cantidad, p.stock)) {
      return `Solo hay ${cantidadLegible(p.stock, p.unidad as UnidadProducto)}`;
    }
    return null;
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

  private async enviar(cuerpo: CrearVentaResumida): Promise<void> {
    this.enviando.set(true);
    this.lineas.update((ls) => ls.map((l) => ({ ...l, error: null })));
    try {
      const { venta, repetida } = await firstValueFrom(
        this.servicio.crearResumida(cuerpo),
      );
      this.guardado.set(true);
      this.aviso.exito(
        repetida
          ? `Esta venta ya estaba registrada con el número ${venta.numero}.`
          : `Venta ${venta.numero} registrada.`,
      );
      await this.router.navigate(['/ventas', venta.idVenta]);
    } catch (error) {
      const leido = leerErrorApi(error);
      if (leido.sinConexion) {
        // Puede haberse guardado: con la misma clave, el backend devuelve la primera venta y no compara el
        // cuerpo (decisión 209). Se bloquea para que nadie corrija creyendo que se guarda la corrección.
        this.cuerpoPendiente = cuerpo;
        this.bloquear(true);
        this.aviso.error(
          'No sabemos si se registró: vuelva a enviarla; si ya estaba, verá la venta guardada.',
        );
      } else {
        // Un 400 no consume la clave: el formulario vuelve a ser editable con la misma.
        this.cuerpoPendiente = null;
        this.bloquear(false);
        this.aviso.errorApi(error, 'No se pudo registrar la venta');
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

  private armar(): CrearVentaResumida {
    const v = this.form.getRawValue();
    return {
      fecha: aIso(v.fecha) as string,
      ...(v.idUsuario !== null ? { idUsuario: v.idUsuario } : {}),
      medioPago: v.medioPago,
      claveEnvio: this.claveEnvio,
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
      e.importe = 'Indique el importe cobrado.';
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

  /** Solo con `usuarios.ver`: sin él no se pide nada que dé 403. */
  private async cargarUsuarios(): Promise<void> {
    if (!this.puedeVerUsuarios()) return;
    try {
      this.usuarios.set(
        await firstValueFrom(this.usuariosServicio.listar('ACTIVOS')),
      );
    } catch {
      // Es solo una ayuda: sin la lista, la venta va a nombre de quien la registra.
      this.usuarios.set([]);
    }
  }
}

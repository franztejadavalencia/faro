import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { format, isAfter, isValid, parseISO } from 'date-fns';
import { firstValueFrom } from 'rxjs';

import { TAMANO_PAGINA } from '@models/http/pagina.model';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { BuscadorProductoComponent } from '@shared/components/buscador-producto/buscador-producto.component';
import { MODULOS } from '@shared/constants/modulos';
import { FormatoFechaPipe } from '@shared/pipes/formato-fecha.pipe';
import { MonedaPipe } from '@shared/pipes/moneda.pipe';
import {
  rangoDelAnio,
  rangoDelMes,
  RangoDeFechas,
} from '@shared/utils/rango-fechas.util';
import { Producto } from '../../catalogo/models/producto.model';
import {
  CuentaDelPlan,
  DocumentoDelAsiento,
  Mayor,
} from '../models/contabilidad.model';
import { ContabilidadService } from '../services/contabilidad.service';
import {
  etiquetaDeDocumentoContable,
  moduloDeDocumentoContable,
  nombreDeNaturaleza,
  nombreDeTipoCuenta,
  rutaDeDocumentoContable,
} from '../utils/contabilidad.util';

const aIso = (fecha: Date | null): string | undefined =>
  fecha && isValid(fecha) ? format(fecha, 'yyyy-MM-dd') : undefined;
const deIso = (texto: string | null): Date | null => {
  if (!texto) return null;
  const fecha = parseISO(texto);
  return isValid(fecha) ? fecha : null;
};
const entero = (texto: string | null): number | null => {
  const n = Number(texto);
  return texto && Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * Libro mayor (V8, `/contabilidad/mayor`, módulo `libro_mayor`): los movimientos de una cuenta en un rango, con el
 * **saldo anterior** y el **saldo acumulado** en el sentido de su naturaleza, y el **auxiliar de un producto** en las
 * cuentas que lo llevan. Las cuentas de resultados vuelven a cero cada 1 de enero (decisión 214). La cuenta, el
 * producto y el rango van en la URL (`?idCuenta=&idProducto=&desde=&hasta=&pagina=`): así se llega desde el diario y
 * el plan. El selector de cuenta lee el plan (`plan_cuentas.ver`) y el de producto, el catálogo (`productos.ver`):
 * sin el permiso no aparecen, y sin plan el mayor funciona por enlace (V8, respuesta 4). Los textos del 400 y el 404
 * salen del backend.
 */
@Component({
  selector: 'app-mayor',
  imports: [
    BuscadorProductoComponent,
    FormatoFechaPipe,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatSelectModule,
    MatTableModule,
    MonedaPipe,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './mayor.component.html',
  styleUrl: './mayor.component.scss',
})
export class MayorComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly servicio = inject(ContabilidadService);
  private readonly session = inject(SessionService);

  protected readonly tamano = TAMANO_PAGINA;
  protected readonly mayor = signal<Mayor | null>(null);
  protected readonly cuentas = signal<CuentaDelPlan[]>([]);
  protected readonly idCuenta = signal<number | null>(null);
  protected readonly idProducto = signal<number | null>(null);
  protected readonly productoElegido = signal<Producto | null>(null);
  protected readonly pagina = signal(1);
  protected readonly cargando = signal(false);
  protected readonly fechasInvalidas = signal(false);

  protected readonly form = inject(FormBuilder).group({
    desde: [null as Date | null],
    hasta: [null as Date | null],
  });
  /** El control del buscador de producto: su valor es el id. */
  protected readonly productoControl = new FormControl<number | null>(null);

  protected readonly puedeVerPlan = computed(() =>
    this.session.puedeVer(MODULOS.PLAN_CUENTAS),
  );
  protected readonly puedeVerProductos = computed(() =>
    this.session.puedeVer(MODULOS.PRODUCTOS),
  );
  /** Las cuentas que reciben movimientos: la agrupadora no. */
  protected readonly cuentasConMovimientos = computed(() =>
    this.cuentas().filter((c) => !c.esAgrupadora),
  );
  /** El filtro por producto solo existe en una cuenta con auxiliar. */
  protected readonly llevaAuxiliar = computed(
    () => !!this.mayor()?.cuenta.usaAuxiliarProducto,
  );
  protected readonly columnas = [
    'fecha',
    'asiento',
    'glosa',
    'documento',
    'producto',
    'debe',
    'haber',
    'saldo',
  ];

  protected readonly tipoCuenta = nombreDeTipoCuenta;
  protected readonly naturaleza = nombreDeNaturaleza;
  protected readonly etiquetaDocumento = etiquetaDeDocumentoContable;
  protected readonly rutaDocumento = rutaDeDocumentoContable;

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap;
    this.idCuenta.set(entero(q.get('idCuenta')));
    this.idProducto.set(entero(q.get('idProducto')));
    this.productoControl.setValue(this.idProducto(), { emitEvent: false });
    this.form.patchValue({
      desde: deIso(q.get('desde')),
      hasta: deIso(q.get('hasta')),
    });
    this.pagina.set(entero(q.get('pagina')) ?? 1);
    void this.cargarCuentas();
    void this.consultar();
  }

  protected cambiarCuenta(id: number | null): void {
    this.idCuenta.set(id);
    this.quitarProducto();
    this.pagina.set(1);
    void this.consultar();
  }

  protected elegirProducto(producto: Producto | null): void {
    this.productoElegido.set(producto);
    this.idProducto.set(producto?.idProducto ?? null);
    this.pagina.set(1);
    void this.consultar();
  }

  protected buscar(): void {
    const { desde, hasta } = this.form.getRawValue();
    this.fechasInvalidas.set(!!desde && !!hasta && isAfter(desde, hasta));
    if (this.fechasInvalidas()) return;
    this.pagina.set(1);
    void this.consultar();
  }

  private atajo(rango: RangoDeFechas): void {
    this.form.patchValue({
      desde: deIso(rango.desde),
      hasta: deIso(rango.hasta),
    });
    this.buscar();
  }

  protected esteMes(): void {
    this.atajo(rangoDelMes());
  }

  protected esteAnio(): void {
    this.atajo(rangoDelAnio());
  }

  protected cambiarPagina(evento: PageEvent): void {
    this.pagina.set(evento.pageIndex + 1);
    void this.consultar();
  }

  /** El documento se abre solo si el rol puede ver su módulo; si no, queda como texto. */
  protected puedeAbrir(d: DocumentoDelAsiento): boolean {
    return this.session.puedeVer(moduloDeDocumentoContable(d.tipo));
  }

  private quitarProducto(): void {
    this.productoElegido.set(null);
    this.idProducto.set(null);
    this.productoControl.setValue(null, { emitEvent: false });
  }

  private async consultar(): Promise<void> {
    const { desde, hasta } = this.form.getRawValue();
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        idCuenta: this.idCuenta(),
        idProducto: this.idProducto(),
        desde: aIso(desde) ?? null,
        hasta: aIso(hasta) ?? null,
        pagina: this.pagina() > 1 ? this.pagina() : null,
      },
    });
    const idCuenta = this.idCuenta();
    if (idCuenta === null) {
      this.mayor.set(null);
      return;
    }
    this.cargando.set(true);
    try {
      const mayor = await firstValueFrom(
        this.servicio.mayor({
          idCuenta,
          idProducto: this.idProducto() ?? undefined,
          desde: aIso(desde),
          hasta: aIso(hasta),
          pagina: this.pagina(),
          tamano: this.tamano,
        }),
      );
      this.mayor.set(mayor);
      // El backend devuelve el rango que usó (por defecto el mes en curso): se muestra.
      this.form.patchValue(
        { desde: deIso(mayor.desde), hasta: deIso(mayor.hasta) },
        { emitEvent: false },
      );
      if (mayor.producto) {
        this.idProducto.set(mayor.producto.idProducto);
      }
    } catch (error) {
      // 400: la cuenta no lleva auxiliar por producto; 404: la cuenta o el producto no existen.
      this.mayor.set(null);
      this.aviso.errorApi(error, 'No se pudo cargar el libro mayor');
    } finally {
      this.cargando.set(false);
    }
  }

  /** Solo con `plan_cuentas.ver`: sin él no se pide nada que dé 403 y el mayor funciona por enlace. */
  private async cargarCuentas(): Promise<void> {
    if (!this.puedeVerPlan()) return;
    try {
      this.cuentas.set(await firstValueFrom(this.servicio.planCuentas()));
    } catch {
      this.cuentas.set([]);
    }
  }
}

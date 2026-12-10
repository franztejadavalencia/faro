import { Component, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';

import { AvisoService } from '@services/sistema/aviso.service';
import { MsgService } from '@services/sistema/msg.service';
import { Linea } from '../models/linea.model';
import {
  CrearProducto,
  Producto,
  UnidadProducto,
} from '../models/producto.model';
import { ProductoService } from '../services/producto.service';
import {
  esCantidadValida,
  esEntero,
  esMontoValido,
  normalizarNumero,
  UNIDADES,
} from '../utils/producto.util';

export interface ProductoFormData {
  /** Con producto, es la edición; sin él, el alta. */
  producto?: Producto;
  /** Líneas activas para elegir (la del producto que se edita se agrega si ya no está activa). */
  lineas: Linea[];
}

const monto = (c: AbstractControl): ValidationErrors | null =>
  esMontoValido(String(c.value ?? '')) ? null : { monto: true };
const cantidad = (c: AbstractControl): ValidationErrors | null =>
  esCantidadValida(String(c.value ?? '')) ? null : { cantidad: true };

/** Con unidad `UNIDAD` la cantidad es entera, así que el stock mínimo también (lo valida también el backend). */
function stockSegunUnidad(grupo: AbstractControl): ValidationErrors | null {
  const unidad = grupo.get('unidad')?.value as UnidadProducto;
  const stock = String(grupo.get('stockMinimo')?.value ?? '');
  return unidad === 'UNIDAD' && esCantidadValida(stock) && !esEntero(stock)
    ? { stockEntero: true }
    : null;
}

/**
 * Alta y edición de un producto (V2a): código (30), nombre (150), línea activa, unidad, precio de venta
 * con impuestos incluidos y stock mínimo. Precio y cantidades son **texto** con su escala: aquí solo se
 * valida el formato, sin convertir a número (decisión 129). El 409 (código repetido, línea inactiva)
 * sale con el texto del backend.
 */
@Component({
  selector: 'app-producto-form-dialog',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
  ],
  templateUrl: './producto-form-dialog.component.html',
  styles: `
    /* Las ayudas largas ocupan su alto (no se enciman) y la primera etiqueta no se corta. */
    #producto-form {
      padding-top: 6px;
    }
    #producto-form mat-form-field {
      margin-bottom: 12px;
    }
    .producto-fila {
      display: grid;
      grid-template-columns: 1fr 1fr;
      /* Sin esto, el campo sin ayuda se estira al alto del que la tiene. */
      align-items: start;
      gap: 0 16px;
    }
    @media (max-width: 480px) {
      .producto-fila {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class ProductoFormDialogComponent {
  private readonly aviso = inject(AvisoService);
  private readonly dialogRef = inject(
    MatDialogRef<ProductoFormDialogComponent, Producto>,
  );
  private readonly msg = inject(MsgService);
  private readonly productos = inject(ProductoService);

  protected readonly data = inject<ProductoFormData>(MAT_DIALOG_DATA);
  protected readonly unidades = UNIDADES;
  protected readonly enviando = signal(false);

  protected readonly lineas = computed(() => {
    const propia = this.data.producto?.linea;
    return propia && !this.data.lineas.some((l) => l.idLinea === propia.idLinea)
      ? [propia, ...this.data.lineas]
      : this.data.lineas;
  });

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      codigo: [
        this.data.producto?.codigo ?? '',
        [Validators.required, Validators.maxLength(30)],
      ],
      nombre: [
        this.data.producto?.nombre ?? '',
        [Validators.required, Validators.maxLength(150)],
      ],
      idLinea: [
        this.data.producto?.linea.idLinea ?? (null as number | null),
        [Validators.required],
      ],
      unidad: [
        (this.data.producto?.unidad ?? 'UNIDAD') as UnidadProducto,
        [Validators.required],
      ],
      precioVenta: [this.data.producto?.precioVenta ?? '', [monto]],
      stockMinimo: [this.data.producto?.stockMinimo ?? '0', [cantidad]],
    },
    { validators: [stockSegunUnidad] },
  );

  protected async guardar(): Promise<void> {
    if (this.enviando()) return;
    const v = this.form.getRawValue();
    const codigo = v.codigo.trim();
    const nombre = v.nombre.trim();
    if (!codigo || !nombre || this.form.invalid || v.idLinea === null) {
      this.form.markAllAsTouched();
      this.aviso.error(this.msg.errorForm);
      return;
    }
    const datos: CrearProducto = {
      codigo,
      nombre,
      idLinea: v.idLinea,
      unidad: v.unidad,
      precioVenta: normalizarNumero(v.precioVenta),
      stockMinimo: normalizarNumero(v.stockMinimo),
    };
    this.enviando.set(true);
    try {
      const producto = this.data.producto
        ? await firstValueFrom(
            this.productos.actualizar(this.data.producto.idProducto, datos),
          )
        : await firstValueFrom(this.productos.crear(datos));
      this.aviso.exito(this.data.producto ? this.msg.updated : this.msg.added);
      this.dialogRef.close(producto);
    } catch (error) {
      this.aviso.errorApi(
        error,
        this.data.producto
          ? 'No se pudo guardar el producto'
          : 'No se pudo crear el producto',
      );
    } finally {
      this.enviando.set(false);
    }
  }
}

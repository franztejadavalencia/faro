import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { AvisoService } from '@services/sistema/aviso.service';
import { Linea } from '../models/linea.model';
import { Producto } from '../models/producto.model';
import { ProductoService } from '../services/producto.service';
import {
  ProductoFormData,
  ProductoFormDialogComponent,
} from './producto-form-dialog.component';

const LACTEOS: Linea = { idLinea: 1, nombre: 'Lácteos', activa: true };
const VIEJA: Linea = { idLinea: 9, nombre: 'Vieja', activa: false };
const LECHE = {
  idProducto: 7,
  codigo: 'L1',
  nombre: 'Leche',
  unidad: 'LITRO',
  precioVenta: '8.50',
  stockMinimo: '2.000',
  activo: true,
  linea: VIEJA,
  stock: '0.000',
} as Producto;

interface Interno {
  form: {
    patchValue(v: Record<string, unknown>): void;
    hasError(e: string): boolean;
    getRawValue(): Record<string, unknown>;
    controls: { precioVenta: { hasError(e: string): boolean } };
  };
  lineas(): Linea[];
  guardar(): Promise<void>;
}

describe('ProductoFormDialogComponent', () => {
  let crearSpy: jasmine.Spy;
  let actualizar: jasmine.Spy;
  let cerrar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function montar(data: ProductoFormData) {
    crearSpy = jasmine.createSpy('crear').and.returnValue(of(LECHE));
    actualizar = jasmine.createSpy('actualizar').and.returnValue(of(LECHE));
    cerrar = jasmine.createSpy('close');
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: ProductoService, useValue: { crear: crearSpy, actualizar } },
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: cerrar } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(ProductoFormDialogComponent);
    f.detectChanges();
    return f.componentInstance as unknown as Interno;
  }
  const llenar = (c: Interno, extra: Record<string, unknown> = {}) =>
    c.form.patchValue({
      codigo: '  L1 ',
      nombre: ' Leche ',
      idLinea: 1,
      unidad: 'LITRO',
      precioVenta: '8,5',
      stockMinimo: '2,5',
      ...extra,
    });

  it('crea con textos recortados y con punto decimal, sin convertir a número', async () => {
    const c = montar({ lineas: [LACTEOS] });
    llenar(c);
    await c.guardar();
    expect(crearSpy).toHaveBeenCalledOnceWith({
      codigo: 'L1',
      nombre: 'Leche',
      idLinea: 1,
      unidad: 'LITRO',
      precioVenta: '8.5',
      stockMinimo: '2.5',
    });
    expect(cerrar).toHaveBeenCalledWith(LECHE);
  });

  it('por defecto la unidad es Unidad y el stock mínimo 0', () => {
    const c = montar({ lineas: [LACTEOS] });
    expect(c.form.getRawValue()).toEqual(
      jasmine.objectContaining({ unidad: 'UNIDAD', stockMinimo: '0' }),
    );
  });

  it('con unidad Unidad el stock mínimo debe ser entero; con kilo, no', async () => {
    const c = montar({ lineas: [LACTEOS] });
    llenar(c, { unidad: 'UNIDAD', stockMinimo: '2.5' });
    expect(c.form.hasError('stockEntero')).toBeTrue();
    await c.guardar();
    expect(crearSpy).not.toHaveBeenCalled();
    llenar(c, { unidad: 'KILOGRAMO', stockMinimo: '2.5' });
    expect(c.form.hasError('stockEntero')).toBeFalse();
    llenar(c, { unidad: 'UNIDAD', stockMinimo: '3' });
    expect(c.form.hasError('stockEntero')).toBeFalse();
  });

  it('rechaza un precio con más de 2 decimales o negativo', async () => {
    const c = montar({ lineas: [LACTEOS] });
    llenar(c, { precioVenta: '8.555' });
    expect(c.form.controls.precioVenta.hasError('monto')).toBeTrue();
    llenar(c, { precioVenta: '-1' });
    expect(c.form.controls.precioVenta.hasError('monto')).toBeTrue();
    await c.guardar();
    expect(crearSpy).not.toHaveBeenCalled();
    expect(aviso.error).toHaveBeenCalled();
  });

  it('al editar actualiza y la línea desactivada del producto sigue entre las opciones', async () => {
    const c = montar({ producto: LECHE, lineas: [LACTEOS] });
    expect(c.lineas().map((l) => l.idLinea)).toEqual([9, 1]);
    await c.guardar();
    expect(actualizar).toHaveBeenCalledOnceWith(
      7,
      jasmine.objectContaining({ idLinea: 9 }),
    );
  });

  it('el 409 (código repetido) deja el diálogo abierto con el aviso del backend', async () => {
    const c = montar({ lineas: [LACTEOS] });
    crearSpy.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );
    llenar(c);
    await c.guardar();
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(cerrar).not.toHaveBeenCalled();
  });
});

import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { AvisoService } from '@services/sistema/aviso.service';
import { CategoriaGasto } from '../models/categoria-gasto.model';
import { CategoriaGastoService } from '../services/categoria-gasto.service';
import {
  CategoriaGastoFormData,
  CategoriaGastoFormDialogComponent,
} from './categoria-gasto-form-dialog.component';

const LUZ: CategoriaGasto = {
  idCategoriaGasto: 1,
  nombre: 'Luz',
  activa: true,
  cuenta: { idCuenta: 10, codigo: '5.2.1.01', nombre: 'Luz' },
};

describe('CategoriaGastoFormDialogComponent', () => {
  let crearSpy: jasmine.Spy;
  let renombrar: jasmine.Spy;
  let cerrar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function montar(data: CategoriaGastoFormData) {
    crearSpy = jasmine.createSpy('crear').and.returnValue(of(LUZ));
    renombrar = jasmine.createSpy('renombrar').and.returnValue(of(LUZ));
    cerrar = jasmine.createSpy('close');
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        {
          provide: CategoriaGastoService,
          useValue: { crear: crearSpy, renombrar },
        },
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: cerrar } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(CategoriaGastoFormDialogComponent);
    f.detectChanges();
    return f.componentInstance as unknown as {
      form: { controls: { nombre: { setValue(v: string): void } } };
      guardar(): Promise<void>;
    };
  }

  it('crea con el nombre recortado y cierra con la categoría', async () => {
    const c = montar({});
    c.form.controls.nombre.setValue('  Luz  ');
    await c.guardar();
    expect(crearSpy).toHaveBeenCalledOnceWith('Luz');
    expect(cerrar).toHaveBeenCalledWith(LUZ);
  });

  it('renombra una existente', async () => {
    const c = montar({ categoria: LUZ });
    c.form.controls.nombre.setValue('Electricidad');
    await c.guardar();
    expect(renombrar).toHaveBeenCalledOnceWith(1, 'Electricidad');
  });

  it('no envía un nombre vacío', async () => {
    const c = montar({});
    c.form.controls.nombre.setValue('   ');
    await c.guardar();
    expect(crearSpy).not.toHaveBeenCalled();
    expect(aviso.error).toHaveBeenCalled();
  });

  it('el 409 deja el diálogo abierto y muestra el texto del backend', async () => {
    const c = montar({});
    crearSpy.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );
    c.form.controls.nombre.setValue('Luz');
    await c.guardar();
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(cerrar).not.toHaveBeenCalled();
  });
});

import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { AvisoService } from '@services/sistema/aviso.service';
import { NegocioService } from '../services/negocio.service';
import {
  CambiarRegimenData,
  CambiarRegimenDialogComponent,
  EXPLICACION_CONFLICTO,
} from './cambiar-regimen-dialog.component';

const DATA: CambiarRegimenData = {
  regimenes: [
    {
      codigo: 'SIMPLIFICADO',
      nombre: 'Simplificado',
      factura: false,
      tasaIva: '0.0000',
      tasaIt: '0.0000',
    },
  ],
  meses: [
    { valor: '2026-12-01', etiqueta: 'Diciembre de 2026' },
    { valor: '2026-11-01', etiqueta: 'Noviembre de 2026' },
  ],
};

describe('CambiarRegimenDialogComponent', () => {
  let cambiarRegimen: jasmine.Spy;
  let cerrar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function montar() {
    cambiarRegimen = jasmine
      .createSpy('cambiarRegimen')
      .and.returnValue(of({ codigo: 'SIMPLIFICADO' }));
    cerrar = jasmine.createSpy('close');
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: NegocioService, useValue: { cambiarRegimen } },
        { provide: MAT_DIALOG_DATA, useValue: DATA },
        { provide: MatDialogRef, useValue: { close: cerrar } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(CambiarRegimenDialogComponent);
    f.detectChanges();
    return f;
  }
  const guardar = (f: { componentInstance: unknown }) =>
    (f.componentInstance as { guardar(): Promise<void> }).guardar();

  it('trae elegido el único régimen distinto y el mes actual; avisa que no recalcula', async () => {
    const f = montar();
    await guardar(f);
    expect(cambiarRegimen).toHaveBeenCalledOnceWith({
      regimen: 'SIMPLIFICADO',
      fechaDesde: '2026-12-01',
    });
    expect(cerrar).toHaveBeenCalled();
    const texto = (f.nativeElement as HTMLElement).textContent ?? '';
    expect(texto).toContain('No se recalculan los documentos ya registrados');
    expect(texto).toContain('la venta neta cambia');
  });

  it('el 409 se muestra en el diálogo con el texto del backend y qué hacer, sin cerrar', async () => {
    const f = montar();
    cambiarRegimen.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: {
              message: 'Ya hay documentos con fecha desde el 01/12/2026',
            },
          }),
      ),
    );
    await guardar(f);
    f.detectChanges();
    const texto = (f.nativeElement as HTMLElement).textContent ?? '';
    expect(texto).toContain('Ya hay documentos con fecha desde el 01/12/2026');
    expect(texto).toContain(EXPLICACION_CONFLICTO);
    expect(cerrar).not.toHaveBeenCalled();
    expect(aviso.errorApi).not.toHaveBeenCalled();
  });

  it('un 400 sale en el aviso', async () => {
    const f = montar();
    cambiarRegimen.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 400 })),
    );
    await guardar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(cerrar).not.toHaveBeenCalled();
  });
});

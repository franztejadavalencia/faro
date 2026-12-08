import { HttpErrorResponse } from '@angular/common/http';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { AvisoService } from '@services/sistema/aviso.service';
import {
  ESPERA_BUSQUEDA_MS,
  PersonaSelectorComponent,
} from '@shared/components/persona-selector/persona-selector.component';
import { PersonaParaProveedor, Proveedor } from '../models/proveedor.model';
import { ProveedorService } from '../services/proveedor.service';
import {
  MOTIVO_YA_ES_PROVEEDOR,
  ProveedorFormData,
  ProveedorFormDialogComponent,
} from './proveedor-form-dialog.component';

const LIBRE: PersonaParaProveedor = {
  idPersona: 5,
  nombre: 'Rosa Quispe',
  tipo: 'NATURAL',
  tipoDocumento: 'CI',
  documento: '123',
  correo: null,
  telefono: null,
  esProveedor: false,
};
const YA: PersonaParaProveedor = {
  ...LIBRE,
  idPersona: 6,
  nombre: 'Lácteos SRL',
  tipo: 'JURIDICA',
  esProveedor: true,
};
const NATURAL: Proveedor = {
  idProveedor: 1,
  idPersona: 5,
  nombre: 'Rosa Quispe',
  tipo: 'NATURAL',
  tipoDocumento: 'CI',
  documento: '123',
  correo: 'rosa@x.com',
  telefono: '700',
  notas: 'Lunes',
  activo: true,
};
const EMPRESA: Proveedor = {
  ...NATURAL,
  idProveedor: 2,
  nombre: 'Lácteos SRL',
  tipo: 'JURIDICA',
  tipoDocumento: 'NIT',
  documento: '1020304',
};

interface Interno {
  form: {
    controls: {
      idPersona: { setValue(v: number): void };
      persona: {
        patchValue(v: Record<string, unknown>): void;
        hasError(e: string): boolean;
        controls: Record<string, { disabled: boolean }>;
      };
      notas: { setValue(v: string): void };
    };
    getRawValue(): { persona: { tipo: string } };
  };
  motivoPersona(p: PersonaParaProveedor): string | null;
  guardar(): Promise<void>;
}
interface InternoSelector {
  buscar(t: string): void;
  cambiarModo(m: 'existente' | 'nueva'): void;
  resultados(): PersonaParaProveedor[];
}

describe('ProveedorFormDialogComponent', () => {
  let crearSpy: jasmine.Spy;
  let actualizar: jasmine.Spy;
  let buscarPersonas: jasmine.Spy;
  let cerrar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function montar(data: ProveedorFormData) {
    crearSpy = jasmine.createSpy('crear').and.returnValue(of(NATURAL));
    actualizar = jasmine.createSpy('actualizar').and.returnValue(of(NATURAL));
    buscarPersonas = jasmine
      .createSpy('buscarPersonas')
      .and.returnValue(of([LIBRE, YA]));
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
          provide: ProveedorService,
          useValue: { crear: crearSpy, actualizar, buscarPersonas },
        },
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: cerrar } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(ProveedorFormDialogComponent);
    f.detectChanges();
    const c = f.componentInstance as unknown as Interno;
    const s = f.debugElement.query(By.directive(PersonaSelectorComponent))
      ?.componentInstance as InternoSelector;
    return { f, c, s };
  }

  describe('alta', () => {
    it('busca con espera y una persona que ya es proveedor sale deshabilitada', fakeAsync(() => {
      const { c, s } = montar({});
      s.buscar('ro');
      s.buscar('ros');
      tick(ESPERA_BUSQUEDA_MS);
      expect(buscarPersonas).toHaveBeenCalledOnceWith('ros');
      expect(s.resultados().length).toBe(2);
      expect(c.motivoPersona(YA)).toBe(MOTIVO_YA_ES_PROVEEDOR);
      expect(c.motivoPersona(LIBRE)).toBeNull();
    }));

    it('crea con una persona existente: solo idPersona y las notas recortadas', async () => {
      const { c } = montar({});
      c.form.controls.idPersona.setValue(5);
      c.form.controls.notas.setValue('  Entrega los lunes ');
      await c.guardar();
      expect(crearSpy).toHaveBeenCalledOnceWith({
        idPersona: 5,
        notas: 'Entrega los lunes',
      });
      expect(cerrar).toHaveBeenCalledWith(NATURAL);
    });

    it('sin elegir persona no crea', async () => {
      const { c } = montar({});
      await c.guardar();
      expect(crearSpy).not.toHaveBeenCalled();
      expect(aviso.error).toHaveBeenCalled();
    });

    it('crea una persona natural nueva: tipo natural, recorta y omite lo vacío', async () => {
      const { c, s } = montar({});
      s.cambiarModo('nueva');
      c.form.controls.persona.patchValue({
        nombre: ' Rosa ',
        paterno: 'Quispe',
        tipoDocumento: 'CI',
        documento: '123',
      });
      await c.guardar();
      expect(crearSpy).toHaveBeenCalledOnceWith({
        persona: {
          tipo: 'NATURAL',
          nombre: 'Rosa',
          paterno: 'Quispe',
          tipoDocumento: 'CI',
          documento: '123',
        },
      });
    });

    it('crea una empresa: razón social como nombre y sin apellidos, aunque estuvieran escritos', async () => {
      const { c, s } = montar({});
      s.cambiarModo('nueva');
      c.form.controls.persona.patchValue({
        tipo: 'JURIDICA',
        nombre: 'Lácteos SRL',
        paterno: 'Perez',
        tipoDocumento: 'NIT',
        documento: '1020304',
      });
      await c.guardar();
      expect(crearSpy).toHaveBeenCalledOnceWith({
        persona: {
          tipo: 'JURIDICA',
          nombre: 'Lácteos SRL',
          tipoDocumento: 'NIT',
          documento: '1020304',
        },
      });
    });

    it('con persona nueva el nombre es obligatorio y el documento va completo', async () => {
      const { c, s } = montar({});
      s.cambiarModo('nueva');
      await c.guardar();
      expect(crearSpy).not.toHaveBeenCalled();
      c.form.controls.persona.patchValue({ nombre: 'Rosa', documento: '123' });
      expect(
        c.form.controls.persona.hasError('documentoIncompleto'),
      ).toBeTrue();
      await c.guardar();
      expect(crearSpy).not.toHaveBeenCalled();
    });

    it('volver a «nueva» después de buscar deja la persona natural por defecto', () => {
      const { c, s } = montar({});
      s.cambiarModo('nueva');
      c.form.controls.persona.patchValue({ tipo: 'JURIDICA' });
      s.cambiarModo('existente');
      s.cambiarModo('nueva');
      expect(c.form.getRawValue().persona.tipo).toBe('NATURAL');
    });

    it('el 409 (ya es proveedor) deja el diálogo abierto con el texto del backend', async () => {
      const { c } = montar({});
      crearSpy.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 409 })),
      );
      c.form.controls.idPersona.setValue(5);
      await c.guardar();
      expect(aviso.errorApi).toHaveBeenCalled();
      expect(cerrar).not.toHaveBeenCalled();
    });
  });

  describe('edición', () => {
    it('una persona natural: el nombre y el documento no se tocan; solo notas y contacto', async () => {
      const { c } = montar({ proveedor: NATURAL });
      expect(c.form.controls.persona.controls['nombre'].disabled).toBeTrue();
      expect(c.form.controls.persona.controls['documento'].disabled).toBeTrue();
      c.form.controls.persona.patchValue({ telefono: ' 71111111 ' });
      c.form.controls.notas.setValue('Martes');
      await c.guardar();
      expect(actualizar).toHaveBeenCalledOnceWith(1, {
        notas: 'Martes',
        persona: { telefono: '71111111' },
      });
    });

    it('sin cambios de contacto solo manda las notas (una persona que es usuario no da 409)', async () => {
      const { c } = montar({ proveedor: NATURAL });
      c.form.controls.notas.setValue('Otro');
      await c.guardar();
      expect(actualizar).toHaveBeenCalledOnceWith(1, { notas: 'Otro' });
    });

    it('una empresa puede cambiar su razón social y es obligatoria', async () => {
      const { c } = montar({ proveedor: EMPRESA });
      expect(c.form.controls.persona.controls['nombre'].disabled).toBeFalse();
      c.form.controls.persona.patchValue({ nombre: '' });
      await c.guardar();
      expect(actualizar).not.toHaveBeenCalled();
      c.form.controls.persona.patchValue({ nombre: 'Lácteos del Sur SRL' });
      await c.guardar();
      expect(actualizar).toHaveBeenCalledOnceWith(2, {
        notas: 'Lunes',
        persona: { nombre: 'Lácteos del Sur SRL' },
      });
    });

    it('el 409 de una persona que es usuario sale en el aviso', async () => {
      const { c } = montar({ proveedor: NATURAL });
      actualizar.and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 409 })),
      );
      c.form.controls.persona.patchValue({ telefono: '1' });
      await c.guardar();
      expect(aviso.errorApi).toHaveBeenCalled();
      expect(cerrar).not.toHaveBeenCalled();
    });
  });
});

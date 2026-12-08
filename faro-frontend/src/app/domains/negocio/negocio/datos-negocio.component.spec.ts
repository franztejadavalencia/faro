import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { Negocio } from '../models/negocio.model';
import { NegocioService } from '../services/negocio.service';
import { DatosNegocioComponent } from './datos-negocio.component';

const NEGOCIO: Negocio = {
  idNegocio: 1,
  nombre: 'Tienda Ana',
  nit: '1234567',
  metodoValuacion: 'PEPS',
  criterioProrrateo: 'PORCENTAJE_VENTAS',
  fechaInicio: '2026-11-01',
  regimenVigente: {
    codigo: 'GENERAL',
    nombre: 'General',
    factura: true,
    tasaIva: '0.1300',
    tasaIt: '0.0300',
    fechaDesde: '2026-11-01',
  },
};

describe('DatosNegocioComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));
  let actualizar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  async function crear(editar = true, negocio: Negocio = NEGOCIO) {
    actualizar = jasmine
      .createSpy('actualizar')
      .and.callFake((d) => of({ ...negocio, ...d }));
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: NegocioService, useValue: { actualizar } },
        { provide: SessionService, useValue: { puedeEditar: () => editar } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(DatosNegocioComponent);
    f.componentRef.setInput('negocio', negocio);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const campo = (f: ComponentFixture<unknown>, i: number) =>
    el(f).querySelectorAll('input')[i] as HTMLInputElement;
  const escribir = (f: ComponentFixture<unknown>, i: number, v: string) => {
    const c = campo(f, i);
    c.value = v;
    c.dispatchEvent(new Event('input'));
    f.detectChanges();
  };

  it('muestra los datos y deja la valuación y el mes de inicio en solo lectura con su motivo', async () => {
    const f = await crear();
    expect(campo(f, 0).value).toBe('Tienda Ana');
    expect(campo(f, 1).value).toBe('1234567');
    expect(el(f).querySelectorAll('input').length).toBe(2);
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('Primero en entrar, primero en salir (PEPS)');
    expect(texto).toContain('Noviembre de 2026');
    expect(texto).toContain('Se fijan al crear el negocio');
  });

  it('guarda el nombre recortado y el NIT; un NIT vacío se envía como null', async () => {
    const f = await crear();
    escribir(f, 0, '  Mi tienda  ');
    escribir(f, 1, '');
    expect(f.componentInstance.haySinEnviar()).toBeTrue();
    await (
      f.componentInstance as unknown as { guardar(): Promise<void> }
    ).guardar();
    expect(actualizar).toHaveBeenCalledOnceWith({
      nombre: 'Mi tienda',
      nit: null,
    });
    expect(aviso.exito).toHaveBeenCalled();
    expect(f.componentInstance.haySinEnviar()).toBeFalse();
  });

  it('no envía un NIT que no tiene de 5 a 20 dígitos', async () => {
    const f = await crear();
    escribir(f, 1, '12ab');
    await (
      f.componentInstance as unknown as { guardar(): Promise<void> }
    ).guardar();
    expect(actualizar).not.toHaveBeenCalled();
    expect(aviso.error).toHaveBeenCalled();
  });

  it('un error del backend sale en el aviso y deja lo escrito', async () => {
    const f = await crear();
    actualizar.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 400 })),
    );
    escribir(f, 0, 'Otro');
    await (
      f.componentInstance as unknown as { guardar(): Promise<void> }
    ).guardar();
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(f.componentInstance.haySinEnviar()).toBeTrue();
  });

  it('sin permiso para editar: campos deshabilitados, sin botones y con el motivo', async () => {
    const f = await crear(false);
    expect(campo(f, 0).disabled).toBeTrue();
    expect(el(f).querySelector('button')).toBeNull();
    expect(el(f).textContent).toContain('No tiene permiso');
  });
});

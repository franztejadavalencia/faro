import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import {
  CriterioProrrateo,
  Negocio,
  ProrrateoLineas,
} from '../models/negocio.model';
import { NegocioService } from '../services/negocio.service';
import {
  AVISO_CIERRE_MANUAL,
  ProrrateoNegocioComponent,
} from './prorrateo-negocio.component';

const negocio = (criterio: CriterioProrrateo): Negocio =>
  ({ idNegocio: 1, criterioProrrateo: criterio }) as Negocio;

const LINEAS: ProrrateoLineas = {
  porcentajes: [
    { idLinea: 1, linea: 'Lácteos', porcentaje: '60.00' },
    { idLinea: 2, linea: 'Abarrotes', porcentaje: '40.00' },
  ],
  suma: '100.00',
  completo: true,
};

describe('ProrrateoNegocioComponent', () => {
  let actualizar: jasmine.Spy;
  let prorrateoLineas: jasmine.Spy;
  let guardarProrrateoLineas: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  async function crear(
    criterio: CriterioProrrateo = 'PORCENTAJE_VENTAS',
    lineas: ProrrateoLineas = LINEAS,
    editar = true,
  ) {
    actualizar = jasmine
      .createSpy('actualizar')
      .and.callFake((d) => of({ ...negocio(criterio), ...d }));
    prorrateoLineas = jasmine
      .createSpy('prorrateoLineas')
      .and.returnValue(of(lineas));
    guardarProrrateoLineas = jasmine.createSpy('guardar').and.callFake((d) =>
      of({
        porcentajes: LINEAS.porcentajes.map((p, i) => ({
          ...p,
          porcentaje: d.porcentajes[i].porcentaje,
        })),
        suma: '100.00',
        completo: true,
      }),
    );
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        {
          provide: NegocioService,
          useValue: { actualizar, prorrateoLineas, guardarProrrateoLineas },
        },
        { provide: SessionService, useValue: { puedeEditar: () => editar } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(ProrrateoNegocioComponent);
    f.componentRef.setInput('negocio', negocio(criterio));
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  interface Interno {
    elegir(c: CriterioProrrateo): void;
    guardarCriterio(): Promise<void>;
    guardarLineas(): Promise<void>;
    puedeGuardarLineas(): boolean;
    campos: { at(i: number): { setValue(v: string): void } };
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const escribir = async (
    f: ComponentFixture<unknown>,
    i: number,
    v: string,
  ) => {
    interno(f).campos.at(i).setValue(v);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
  };

  it('con un criterio por ventas no muestra la tabla ni pide las líneas', async () => {
    const f = await crear('PORCENTAJE_VENTAS');
    expect(prorrateoLineas).not.toHaveBeenCalled();
    expect(el(f).textContent).not.toContain('Porcentaje por línea');
  });

  it('cambiar el criterio no guarda hasta «Guardar criterio»; guarda solo ese campo', async () => {
    const f = await crear();
    interno(f).elegir('UNIDADES');
    f.detectChanges();
    expect(f.componentInstance.haySinEnviar()).toBeTrue();
    await interno(f).guardarCriterio();
    expect(actualizar).toHaveBeenCalledOnceWith({
      criterioProrrateo: 'UNIDADES',
    });
    expect(aviso.exito).toHaveBeenCalled();
  });

  it('elegir el manual muestra la tabla y el aviso del cierre', async () => {
    const f = await crear();
    interno(f).elegir('MANUAL_LINEA');
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    expect(prorrateoLineas).toHaveBeenCalledTimes(1);
    expect(el(f).textContent).toContain(AVISO_CIERRE_MANUAL);
    expect(el(f).querySelectorAll('input[inputmode="decimal"]').length).toBe(2);
    expect(el(f).textContent).toContain('Completo');
  });

  it('suma en vivo exacta: avisa lo que falta y bloquea guardar hasta llegar a 100', async () => {
    const f = await crear('MANUAL_LINEA');
    await escribir(f, 0, '33.33');
    await escribir(f, 1, '33.33');
    expect(el(f).textContent).toContain('le faltan');
    expect(el(f).textContent).toContain('33,34');
    expect(interno(f).puedeGuardarLineas()).toBeFalse();
    await interno(f).guardarLineas();
    expect(guardarProrrateoLineas).not.toHaveBeenCalled();
    await escribir(f, 1, '66.67');
    expect(el(f).textContent).toContain('Completo');
    expect(interno(f).puedeGuardarLineas()).toBeTrue();
  });

  it('se pasa de 100: lo dice y no deja guardar', async () => {
    const f = await crear('MANUAL_LINEA');
    await escribir(f, 0, '70');
    expect(el(f).textContent).toContain('se pasa por');
    expect(interno(f).puedeGuardarLineas()).toBeFalse();
  });

  it('guarda el juego completo con 2 decimales', async () => {
    const f = await crear('MANUAL_LINEA');
    await escribir(f, 0, '25,5');
    await escribir(f, 1, '74.5');
    await interno(f).guardarLineas();
    expect(guardarProrrateoLineas).toHaveBeenCalledOnceWith({
      porcentajes: [
        { idLinea: 1, porcentaje: '25.50' },
        { idLinea: 2, porcentaje: '74.50' },
      ],
    });
    expect(f.componentInstance.haySinEnviar()).toBeFalse();
  });

  it('un error del backend al guardar sale en el aviso y conserva lo escrito', async () => {
    const f = await crear('MANUAL_LINEA');
    await escribir(f, 0, '50');
    await escribir(f, 1, '50');
    guardarProrrateoLineas.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 400 })),
    );
    await interno(f).guardarLineas();
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(f.componentInstance.haySinEnviar()).toBeTrue();
  });

  it('manual sin líneas: dice «Aún no hay líneas» y deja guardar el criterio', async () => {
    const f = await crear('PORCENTAJE_VENTAS', {
      porcentajes: [],
      suma: '0.00',
      completo: false,
    });
    interno(f).elegir('MANUAL_LINEA');
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    expect(el(f).textContent).toContain('Aún no hay líneas');
    const enlace = el(f).querySelector('a[href="/lineas"]');
    expect(enlace?.textContent).toContain('Ir a líneas');
    await interno(f).guardarCriterio();
    expect(actualizar).toHaveBeenCalledOnceWith({
      criterioProrrateo: 'MANUAL_LINEA',
    });
  });

  it('sin permiso para editar no hay botones y los campos no se tocan', async () => {
    const f = await crear('MANUAL_LINEA', LINEAS, false);
    expect(el(f).querySelector('button')).toBeNull();
    expect(
      (el(f).querySelector('input[inputmode="decimal"]') as HTMLInputElement)
        .disabled,
    ).toBeTrue();
  });
});

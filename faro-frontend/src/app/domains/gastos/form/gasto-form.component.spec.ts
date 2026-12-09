import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import localeEs from '@angular/common/locales/es';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import { provideRouter, Router } from '@angular/router';
import { es } from 'date-fns/locale';
import { of, Subject, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { hoyEnNegocio } from '@shared/utils/fecha-negocio.util';
import { CategoriaGastoService } from '../../negocio/services/categoria-gasto.service';
import { Gasto, ResultadoGasto } from '../models/gasto.model';
import { GastoService } from '../services/gasto.service';
import { GastoFormComponent } from './gasto-form.component';

const GASTO = { idGasto: 21, numero: 5 } as Gasto;
const NUEVO: ResultadoGasto = { gasto: GASTO, repetida: false };
const CATEGORIAS = [
  {
    idCategoriaGasto: 4,
    nombre: 'Servicios básicos',
    activa: true,
    cuenta: { idCuenta: 1, codigo: '5.2.1.01', nombre: 'Servicios' },
  },
];
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

interface Interno {
  form: GastoFormComponent['form'];
  claveEnvio: string;
  bloqueado(): boolean;
  alCambiarFactura(v: boolean): void;
  registrar(): Promise<void>;
  reenviar(): Promise<void>;
}

describe('GastoFormComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let crearGasto: jasmine.Spy;
  let categorias: jasmine.Spy;
  let navegar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    opts: {
      verCategorias?: boolean;
      sinCategorias?: boolean;
      respuesta?: unknown;
    } = {},
  ) {
    const { verCategorias = true, sinCategorias = false } = opts;
    crearGasto = jasmine
      .createSpy('crear')
      .and.returnValue(opts.respuesta ?? of(NUEVO));
    categorias = jasmine
      .createSpy('listar')
      .and.returnValue(of(sinCategorias ? [] : CATEGORIAS));
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideDateFnsAdapter(),
        { provide: MAT_DATE_LOCALE, useValue: es },
        provideRouter([]),
        { provide: GastoService, useValue: { crear: crearGasto } },
        { provide: CategoriaGastoService, useValue: { listar: categorias } },
        {
          provide: SessionService,
          useValue: { puedeVer: () => verCategorias },
        },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(GastoFormComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  /** Llena lo mínimo para registrar. */
  function llenar(f: ComponentFixture<unknown>, monto = '350') {
    interno(f).form.patchValue({
      idCategoriaGasto: 4,
      descripcion: 'Luz de diciembre',
      monto,
    });
  }
  const boton = (f: ComponentFixture<unknown>, texto: string) =>
    Array.from(el(f).querySelectorAll('button')).find((b) =>
      b.textContent?.includes(texto),
    );
  const error400 = (message: string) =>
    throwError(
      () => new HttpErrorResponse({ status: 400, error: { message } }),
    );
  const sinRespuesta = () =>
    throwError(
      () =>
        new HttpErrorResponse({
          status: 0,
          error: new ProgressEvent('error'),
        }),
    );

  describe('registro', () => {
    it('arranca con la fecha de hoy en La Paz, efectivo, sin factura y sin repetirse', async () => {
      const f = crear();
      await asentar(f);
      const v = interno(f).form.getRawValue();
      const hoy = v.fecha!;
      expect(
        `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`,
      ).toBe(hoyEnNegocio());
      expect(v.medioPago).toBe('EFECTIVO');
      expect(v.conFactura).toBeFalse();
      expect(v.esRecurrente).toBeFalse();
      expect(categorias).toHaveBeenCalledWith();
    });

    it('registra: manda la clave, el monto con punto, sin número de factura, y va al detalle con el aviso', async () => {
      const f = crear();
      llenar(f, '350,5');
      await interno(f).registrar();
      const datos = crearGasto.calls.mostRecent().args[0];
      expect(datos).toEqual({
        fecha: hoyEnNegocio(),
        idCategoriaGasto: 4,
        descripcion: 'Luz de diciembre',
        monto: '350.5',
        conFactura: false,
        medioPago: 'EFECTIVO',
        esRecurrente: false,
        claveEnvio: interno(f).claveEnvio,
      });
      expect(datos.claveEnvio).toMatch(UUID);
      expect(aviso.exito).toHaveBeenCalledWith('Gasto 5 registrado.');
      expect(navegar).toHaveBeenCalledWith(['/gastos', 21]);
    });

    it('con factura, banco y recurrente lo manda todo', async () => {
      const f = crear();
      llenar(f);
      interno(f).form.patchValue({
        conFactura: true,
        numeroFactura: ' 1234 ',
        medioPago: 'BANCO',
        esRecurrente: true,
      });
      await interno(f).registrar();
      expect(crearGasto.calls.mostRecent().args[0]).toEqual(
        jasmine.objectContaining({
          conFactura: true,
          numeroFactura: '1234',
          medioPago: 'BANCO',
          esRecurrente: true,
        }),
      );
    });

    it('apagar «Con factura» borra el número y no se envía', async () => {
      const f = crear();
      llenar(f);
      interno(f).form.patchValue({ conFactura: true, numeroFactura: '99' });
      interno(f).alCambiarFactura(false);
      interno(f).form.patchValue({ conFactura: false });
      await interno(f).registrar();
      expect(interno(f).form.controls.numeroFactura.value).toBe('');
      expect(
        'numeroFactura' in crearGasto.calls.mostRecent().args[0],
      ).toBeFalse();
    });

    it('el número de factura solo aparece con factura', async () => {
      const f = crear();
      await asentar(f);
      expect(el(f).textContent).not.toContain('Número de factura');
      interno(f).form.patchValue({ conFactura: true });
      f.detectChanges();
      expect(el(f).textContent).toContain('Número de factura');
    });

    it('exige categoría, descripción y monto, y no envía', async () => {
      const f = crear();
      await interno(f).registrar();
      f.detectChanges();
      expect(crearGasto).not.toHaveBeenCalled();
      expect(el(f).textContent).toContain('Elija una categoría.');
      expect(el(f).textContent).toContain('Indique la descripción del gasto.');
      expect(el(f).textContent).toContain('Indique el monto pagado.');
      expect(aviso.error).toHaveBeenCalled();
    });

    it('el monto debe ser mayor que 0 y de hasta 2 decimales', async () => {
      const f = crear();
      llenar(f, '0');
      await interno(f).registrar();
      f.detectChanges();
      expect(el(f).textContent).toContain('mayor que 0, con hasta 2 decimales');
      interno(f).form.patchValue({ monto: '10.123' });
      await interno(f).registrar();
      expect(crearGasto).not.toHaveBeenCalled();
      interno(f).form.patchValue({ monto: '10,12' });
      await interno(f).registrar();
      expect(crearGasto).toHaveBeenCalledTimes(1);
    });
  });

  describe('categorías', () => {
    it('sin categorias_gasto.ver lo explica, no pide nada y no deja registrar', async () => {
      const f = crear({ verCategorias: false });
      await asentar(f);
      expect(categorias).not.toHaveBeenCalled();
      expect(el(f).textContent).toContain(
        'no puede ver las categorías de gasto',
      );
      expect(el(f).textContent).toContain('Categorías de gasto · Ver');
      expect(el(f).querySelector('form')).toBeNull();
      expect(boton(f, 'Registrar')).toBeUndefined();
      expect(aviso.errorApi).not.toHaveBeenCalled();
    });

    it('sin ninguna categoría activa ofrece ir a categorías de gasto', async () => {
      const f = crear({ sinCategorias: true });
      await asentar(f);
      const enlace = Array.from(el(f).querySelectorAll('a')).find((a) =>
        a.textContent?.includes('Ir a categorías de gasto'),
      );
      expect(enlace?.getAttribute('href')).toBe(
        '/configuracion/categorias-gasto',
      );
    });
  });

  describe('guard de cambios sin enviar', () => {
    it('no pregunta si no se escribió nada y sí después de escribir', async () => {
      const f = crear();
      await asentar(f);
      expect(f.componentInstance.haySinEnviar()).toBeFalse();
      interno(f).form.patchValue({ monto: '5' });
      expect(f.componentInstance.haySinEnviar()).toBeTrue();
    });

    it('tampoco pregunta después de registrar', async () => {
      const f = crear();
      llenar(f);
      await interno(f).registrar();
      expect(f.componentInstance.haySinEnviar()).toBeFalse();
    });
  });

  describe('claveEnvio y reenvío', () => {
    it('un formulario nuevo trae otra clave', () => {
      const a = crear().componentInstance as unknown as Interno;
      const claveA = a.claveEnvio;
      TestBed.resetTestingModule();
      const b = crear().componentInstance as unknown as Interno;
      expect(claveA).toMatch(UUID);
      expect(b.claveEnvio).toMatch(UUID);
      expect(b.claveEnvio).not.toBe(claveA);
    });

    it('un 200 es un gasto ya guardado: va al detalle con el aviso correspondiente', async () => {
      const f = crear({ respuesta: of({ gasto: GASTO, repetida: true }) });
      llenar(f);
      await interno(f).registrar();
      expect(aviso.exito).toHaveBeenCalledWith(
        'Este gasto ya estaba registrado con el número 5.',
      );
      expect(navegar).toHaveBeenCalledWith(['/gastos', 21]);
    });

    it('sin respuesta el formulario queda de solo lectura y avisa que no se sabe si se registró', async () => {
      const f = crear({ respuesta: sinRespuesta() });
      llenar(f);
      await interno(f).registrar();
      f.detectChanges();
      expect(aviso.error).toHaveBeenCalledWith(
        'No sabemos si se registró: vuelva a enviarlo; si ya estaba, verá el gasto guardado.',
      );
      expect(aviso.errorApi).not.toHaveBeenCalled();
      expect(interno(f).bloqueado()).toBeTrue();
      expect(interno(f).form.disabled).toBeTrue();
      expect(boton(f, 'Reenviar')).toBeDefined();
      expect(boton(f, 'Registrar')?.disabled).toBeTrue();
      expect(navegar).not.toHaveBeenCalled();
      // Bloqueado, «Registrar» no hace nada.
      await interno(f).registrar();
      expect(crearGasto).toHaveBeenCalledTimes(1);
    });

    it('«Reenviar» manda el mismo cuerpo con la misma clave', async () => {
      const f = crear({ respuesta: sinRespuesta() });
      llenar(f);
      await interno(f).registrar();
      const primero = crearGasto.calls.mostRecent().args[0];
      crearGasto.and.returnValue(of(NUEVO));
      await interno(f).reenviar();
      const segundo = crearGasto.calls.mostRecent().args[0];
      expect(crearGasto).toHaveBeenCalledTimes(2);
      expect(segundo).toEqual(primero);
      expect(segundo.claveEnvio).toBe(primero.claveEnvio);
      expect(navegar).toHaveBeenCalledWith(['/gastos', 21]);
    });

    it('el reenvío con 200 después del corte va al detalle del gasto guardado', async () => {
      const f = crear({ respuesta: sinRespuesta() });
      llenar(f);
      await interno(f).registrar();
      crearGasto.and.returnValue(of({ gasto: GASTO, repetida: true }));
      await interno(f).reenviar();
      expect(aviso.exito).toHaveBeenCalledWith(
        'Este gasto ya estaba registrado con el número 5.',
      );
      expect(f.componentInstance.haySinEnviar()).toBeFalse();
    });

    it('si el reenvío da 400, el formulario vuelve a ser editable y conserva la clave', async () => {
      const f = crear({ respuesta: sinRespuesta() });
      llenar(f);
      await interno(f).registrar();
      const clave = crearGasto.calls.mostRecent().args[0].claveEnvio;
      crearGasto.and.returnValue(error400('El mes de la fecha está cerrado.'));
      await interno(f).reenviar();
      f.detectChanges();
      expect(interno(f).bloqueado()).toBeFalse();
      expect(interno(f).form.enabled).toBeTrue();
      expect(boton(f, 'Registrar')?.disabled).toBeFalse();
      expect(aviso.errorApi).toHaveBeenCalled();
      // Corrige y reenvía: misma clave.
      interno(f).form.patchValue({ monto: '400' });
      crearGasto.and.returnValue(of(NUEVO));
      await interno(f).registrar();
      const ultimo = crearGasto.calls.mostRecent().args[0];
      expect(ultimo.claveEnvio).toBe(clave);
      expect(ultimo.monto).toBe('400');
    });

    it('un 400 (el régimen no factura) deja el formulario editable, sin bloqueo, con la misma clave', async () => {
      const f = crear({
        respuesta: error400(
          'El régimen Simplificado no tiene crédito fiscal: registre el gasto sin factura.',
        ),
      });
      llenar(f);
      interno(f).form.patchValue({ conFactura: true });
      await interno(f).registrar();
      expect(interno(f).bloqueado()).toBeFalse();
      expect(boton(f, 'Reenviar')).toBeUndefined();
      expect(aviso.errorApi).toHaveBeenCalled();
      const clave = crearGasto.calls.mostRecent().args[0].claveEnvio;
      interno(f).form.patchValue({ conFactura: false });
      crearGasto.and.returnValue(of(NUEVO));
      await interno(f).registrar();
      expect(crearGasto.calls.mostRecent().args[0].claveEnvio).toBe(clave);
      expect(navegar).toHaveBeenCalledTimes(1);
    });

    it('«Registrar» se deshabilita mientras envía y un segundo clic no repite el gasto', async () => {
      const respuesta = new Subject<ResultadoGasto>();
      const f = crear({ respuesta });
      llenar(f);
      const primero = interno(f).registrar();
      void interno(f).registrar();
      f.detectChanges();
      expect(crearGasto).toHaveBeenCalledTimes(1);
      expect(boton(f, 'Registrando')?.disabled).toBeTrue();
      respuesta.next(NUEVO);
      respuesta.complete();
      await primero;
      expect(navegar).toHaveBeenCalledTimes(1);
    });
  });
});

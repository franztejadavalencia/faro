import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import localeEs from '@angular/common/locales/es';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import { provideRouter } from '@angular/router';
import { es } from 'date-fns/locale';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { hoyEnNegocio } from '@shared/utils/fecha-negocio.util';
import { Gasto, GastoRecurrente } from '../models/gasto.model';
import { GastoService } from '../services/gasto.service';
import { RecurrentesComponent } from './recurrentes.component';

const base: Gasto = {
  idGasto: 1,
  numero: 1,
  fecha: '2026-11-05',
  categoria: { idCategoriaGasto: 4, nombre: 'Servicios básicos' },
  descripcion: 'Luz',
  regimen: { idRegimen: 1, codigo: 'GENERAL', nombre: 'General' },
  conFactura: true,
  numeroFactura: '777',
  medioPago: 'BANCO',
  bruto: '350.00',
  iva: '45.50',
  neto: '304.50',
  esRecurrente: true,
  idGastoOrigen: null,
  anulado: false,
  motivoAnulacion: null,
  usuarioAnulacion: null,
};
const LUZ: GastoRecurrente = { ...base, yaCopiado: false, copia: null };
const ALQUILER: GastoRecurrente = {
  ...base,
  idGasto: 2,
  numero: 2,
  descripcion: 'Alquiler',
  conFactura: false,
  numeroFactura: null,
  medioPago: 'EFECTIVO',
  bruto: '1500.00',
  yaCopiado: false,
  copia: null,
};
const INTERNET: GastoRecurrente = {
  ...base,
  idGasto: 3,
  numero: 3,
  descripcion: 'Internet',
  bruto: '200.00',
  yaCopiado: true,
  copia: { idGasto: 30, numero: 12, fecha: '2026-12-09', bruto: '210.00' },
};
const copia = (id: number, numero: number, desc: string, bruto: string) =>
  ({ ...base, idGasto: id, numero, descripcion: desc, bruto }) as Gasto;

describe('RecurrentesComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let recurrentes: jasmine.Spy;
  let copiar: jasmine.Spy;
  let confirmar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    opts: { lista?: GastoRecurrente[]; respuesta?: unknown } = {},
  ) {
    recurrentes = jasmine
      .createSpy('recurrentes')
      .and.callFake(() => of(opts.lista ?? [LUZ, ALQUILER, INTERNET]));
    copiar = jasmine.createSpy('copiar').and.returnValue(
      opts.respuesta ??
        of({
          copiados: [copia(40, 13, 'Luz', '350.00')],
          yaCopiados: [],
        }),
    );
    confirmar = jasmine.createSpy('confirmar').and.resolveTo(true);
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
        {
          provide: GastoService,
          useValue: { recurrentes, copiarRecurrentes: copiar },
        },
        { provide: ConfirmacionService, useValue: { confirmar } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(RecurrentesComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  interface Interno {
    fecha: { value: Date | null; setValue(d: Date | null, o?: object): void };
    alElegirFecha(f: Date | null): Promise<void>;
    marcar(id: number, v: boolean): void;
    escribirMonto(id: number, v: string): void;
    escribirFactura(id: number, v: string): void;
    seguirAlMesSiguiente(id: number, v: boolean): void;
    copiar(): Promise<void>;
    marcadas(): number;
    errores(): Map<number, string>;
    filas(): { marcado: boolean; monto: string }[];
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;
  const boton = (f: ComponentFixture<unknown>, texto: string) =>
    Array.from(el(f).querySelectorAll('button')).find((b) =>
      b.textContent?.includes(texto),
    );
  const error400 = (message: string) =>
    throwError(
      () => new HttpErrorResponse({ status: 400, error: { message } }),
    );

  it('pide los recurrentes con la fecha de hoy y dice de qué mes son', async () => {
    const f = crear();
    await asentar(f);
    expect(recurrentes).toHaveBeenCalledWith(hoyEnNegocio());
    const mes = el(f).querySelector('.copia-mes')?.textContent ?? '';
    expect(mes).toContain('Se copian los gastos que se repiten de');
    expect(mes).toMatch(/de \d{4}/);
    expect(el(f).querySelectorAll('tbody tr').length).toBe(3);
  });

  it('cambiar la fecha vuelve a pedir la lista del mes anterior a esa fecha', async () => {
    const f = crear();
    await asentar(f);
    await interno(f).alElegirFecha(new Date(2026, 10, 20));
    await asentar(f);
    expect(recurrentes.calls.mostRecent().args[0]).toBe('2026-11-20');
    expect(el(f).querySelector('.copia-mes')?.textContent).toContain(
      'octubre de 2026',
    );
  });

  it('con cambios sin copiar, cambiar la fecha pregunta y, si no acepta, conserva todo', async () => {
    const f = crear();
    await asentar(f);
    interno(f).escribirMonto(1, '400');
    confirmar.and.resolveTo(false);
    const llamadas = recurrentes.calls.count();
    await interno(f).alElegirFecha(new Date(2026, 10, 20));
    expect(confirmar).toHaveBeenCalled();
    expect(recurrentes.calls.count()).toBe(llamadas);
    expect(interno(f).filas()[0].monto).toBe('400');
    confirmar.and.resolveTo(true);
    await interno(f).alElegirFecha(new Date(2026, 10, 20));
    await asentar(f);
    expect(recurrentes.calls.count()).toBe(llamadas + 1);
    expect(interno(f).filas()[0].monto).toBe('350.00');
  });

  it('los ya copiados salen deshabilitados con «Ya copiado», su número, su monto y un enlace', async () => {
    const f = crear();
    await asentar(f);
    const ya = el(f).querySelector('.copia-ya');
    expect(ya?.textContent).toContain('Ya copiado');
    expect(ya?.textContent).toContain('gasto N.º 12');
    expect(ya?.textContent).toContain('Bs 210,00');
    expect(ya?.querySelector('mat-icon')).not.toBeNull();
    expect(ya?.querySelector('a')?.getAttribute('href')).toBe('/gastos/30');
    const casilla = el(f).querySelector(
      'tr.copia-copiado input[type="checkbox"]',
    ) as HTMLInputElement;
    expect(casilla.disabled).toBeTrue();
    // Solo se pueden copiar los otros dos.
    expect(interno(f).marcadas()).toBe(2);
  });

  it('copiar manda solo lo marcado, con el monto solo si cambió y sin clave de envío', async () => {
    const f = crear();
    await asentar(f);
    interno(f).marcar(2, false);
    await interno(f).copiar();
    const datos = copiar.calls.mostRecent().args[0];
    expect(datos.fecha).toBe(hoyEnNegocio());
    expect(datos.gastos).toEqual([{ idGastoOrigen: 1 }]);
    expect('claveEnvio' in datos).toBeFalse();
  });

  it('un monto corregido viaja normalizado; el número de factura y el corte de la cadena también', async () => {
    const f = crear();
    await asentar(f);
    interno(f).marcar(2, false);
    interno(f).escribirMonto(1, '380,5');
    interno(f).escribirFactura(1, ' 888 ');
    interno(f).seguirAlMesSiguiente(1, false);
    await interno(f).copiar();
    expect(copiar.calls.mostRecent().args[0].gastos).toEqual([
      {
        idGastoOrigen: 1,
        monto: '380.5',
        numeroFactura: '888',
        esRecurrente: false,
      },
    ]);
  });

  it('el número de factura solo se ofrece en los que tenían factura y con la ayuda del régimen', async () => {
    const f = crear();
    await asentar(f);
    const filas = Array.from(el(f).querySelectorAll('tbody tr'));
    // Luz (con factura) sí; Alquiler (sin factura) no; Internet (ya copiado) no.
    expect(
      filas[0].querySelector('input[aria-label^="Número de factura"]'),
    ).not.toBeNull();
    expect(
      filas[1].querySelector('input[aria-label^="Número de factura"]'),
    ).toBeNull();
    expect(
      filas[2].querySelector('input[aria-label^="Número de factura"]'),
    ).toBeNull();
    expect(el(f).querySelector('#ayuda-factura')?.textContent).toContain(
      'ya no factura, la copia va sin factura',
    );
  });

  it('un monto inválido no se envía y se explica', async () => {
    const f = crear();
    await asentar(f);
    interno(f).escribirMonto(1, '0');
    expect(interno(f).errores().get(1)).toContain('mayor que 0');
    interno(f).escribirMonto(1, '10.123');
    expect(interno(f).errores().get(1)).toContain('2 decimales');
    await interno(f).copiar();
    expect(copiar).not.toHaveBeenCalled();
    expect(aviso.error).toHaveBeenCalled();
  });

  it('sin ninguna fila marcada no copia', async () => {
    const f = crear();
    await asentar(f);
    interno(f).marcar(1, false);
    interno(f).marcar(2, false);
    f.detectChanges();
    expect(boton(f, 'Copiar 0 gastos')?.disabled).toBeTrue();
    await interno(f).copiar();
    expect(copiar).not.toHaveBeenCalled();
    expect(aviso.error).toHaveBeenCalledWith(
      'Elija al menos un gasto para copiar.',
    );
  });

  it('muestra el resultado con lo copiado y lo que ya estaba, sin duplicar, y vuelve a armar la lista', async () => {
    const f = crear({
      respuesta: of({
        copiados: [copia(40, 13, 'Luz', '350.00')],
        yaCopiados: [copia(30, 12, 'Internet', '210.00')],
      }),
    });
    await asentar(f);
    const antes = recurrentes.calls.count();
    await interno(f).copiar();
    await asentar(f);
    const r = el(f).querySelector('.copia-resultado')?.textContent ?? '';
    expect(r).toContain('Se copió 1 gasto');
    expect(r).toContain('Gasto 13');
    expect(r).toContain('Ya estaban copiados');
    expect(r).toContain('Gasto 12');
    expect(aviso.exito).toHaveBeenCalledWith('Se copió 1 gasto.');
    expect(recurrentes.calls.count()).toBe(antes + 1);
    expect(f.componentInstance.haySinEnviar()).toBeFalse();
  });

  it('un 400 conserva el formulario y muestra el texto del backend', async () => {
    const f = crear({
      respuesta: error400(
        'La categoría «Servicios básicos» está desactivada: reactívela o quite sus gastos de la copia.',
      ),
    });
    await asentar(f);
    interno(f).escribirMonto(1, '400');
    await interno(f).copiar();
    f.detectChanges();
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(interno(f).filas()[0].monto).toBe('400');
    expect(el(f).querySelector('.copia-error')?.textContent).toContain(
      'está desactivada',
    );
    // Esta explicación solo es para el número de factura.
    expect(el(f).querySelector('.copia-error')?.textContent).not.toContain(
      'deje vacío el número de factura',
    );
  });

  it('el 400 del número de factura explica que el régimen de este mes ya no factura y conserva el formulario', async () => {
    const f = crear({
      respuesta: error400(
        'El número de factura solo va en un gasto con factura.',
      ),
    });
    await asentar(f);
    interno(f).escribirFactura(1, '888');
    await interno(f).copiar();
    f.detectChanges();
    const error = el(f).querySelector('.copia-error')?.textContent ?? '';
    expect(error).toContain(
      'El número de factura solo va en un gasto con factura.',
    );
    expect(error).toContain('la copia va sin factura');
    expect(error).toContain('deje vacío el número de factura');
    expect(interno(f).filas().length).toBe(3);
    expect(f.componentInstance.haySinEnviar()).toBeTrue();
  });

  it('sin respuesta no bloquea nada: se puede volver a copiar sin duplicar', async () => {
    const f = crear({
      respuesta: throwError(
        () =>
          new HttpErrorResponse({
            status: 0,
            error: new ProgressEvent('error'),
          }),
      ),
    });
    await asentar(f);
    await interno(f).copiar();
    expect(aviso.error).toHaveBeenCalledWith(
      'No hubo respuesta del servidor. Puede volver a copiar: lo que ya se copió no se duplica.',
    );
    expect(aviso.errorApi).not.toHaveBeenCalled();
    expect(boton(f, 'Copiar 2 gastos')?.disabled).toBeFalse();
    copiar.and.returnValue(
      of({ copiados: [], yaCopiados: [copia(40, 13, 'Luz', '350.00')] }),
    );
    await interno(f).copiar();
    f.detectChanges();
    expect(copiar).toHaveBeenCalledTimes(2);
    expect(el(f).querySelector('.copia-resultado')?.textContent).toContain(
      'Ya estaban copiados',
    );
  });

  it('sin recurrentes lo dice y ofrece volver', async () => {
    const f = crear({ lista: [] });
    await asentar(f);
    expect(el(f).textContent).toContain(
      'El mes anterior no tiene gastos que se repitan.',
    );
    expect(boton(f, 'Copiar')).toBeUndefined();
  });

  it('el guard solo pregunta si hay algo corregido, quitado o con la cadena cortada', async () => {
    const f = crear();
    await asentar(f);
    expect(f.componentInstance.haySinEnviar()).toBeFalse();
    interno(f).escribirMonto(1, '400');
    expect(f.componentInstance.haySinEnviar()).toBeTrue();
    interno(f).escribirMonto(1, '350.00');
    expect(f.componentInstance.haySinEnviar()).toBeFalse();
    interno(f).marcar(2, false);
    expect(f.componentInstance.haySinEnviar()).toBeTrue();
    interno(f).marcar(2, true);
    interno(f).seguirAlMesSiguiente(2, false);
    expect(f.componentInstance.haySinEnviar()).toBeTrue();
  });
});

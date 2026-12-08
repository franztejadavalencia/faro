import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { respuestaSesion } from '../../../../testing/sesion-prueba';
import { AvisoService } from '@services/sistema/aviso.service';
import { EstadoCuenta2fa } from '../models/cuenta-2fa.model';
import { Cuenta2faService } from '../services/cuenta-2fa.service';
import {
  CuentaSeguridadComponent,
  TEXTO_SOLO_DUENO,
} from './cuenta-seguridad.component';

const QR = 'data:image/png;base64,iVBORw0KGgo=';
const CODIGOS = Array.from({ length: 10 }, (_, i) => `AAAA${i}-BBBB${i}`);

describe('CuentaSeguridadComponent', () => {
  let estado: jasmine.Spy;
  let configurar: jasmine.Spy;
  let activar: jasmine.Spy;
  let desactivar: jasmine.Spy;
  let regenerarCodigos: jasmine.Spy;
  let abrir: jasmine.Spy;
  let resultadoDialogo: unknown;
  let aviso: jasmine.SpyObj<AvisoService>;

  async function crear(
    inicial: EstadoCuenta2fa | HttpErrorResponse = {
      activo: false,
      codigosRespaldoRestantes: 0,
    },
  ) {
    estado = jasmine
      .createSpy('estado')
      .and.returnValue(
        inicial instanceof HttpErrorResponse
          ? throwError(() => inicial)
          : of(inicial),
      );
    configurar = jasmine
      .createSpy('configurar')
      .and.returnValue(
        of({ qr: QR, uri: 'otpauth://x', claveManual: 'ABCD EFGH' }),
      );
    activar = jasmine
      .createSpy('activar')
      .and.returnValue(of({ ...respuestaSesion(), codigosRespaldo: CODIGOS }));
    desactivar = jasmine
      .createSpy('desactivar')
      .and.returnValue(of(respuestaSesion()));
    regenerarCodigos = jasmine
      .createSpy('regenerarCodigos')
      .and.returnValue(of(CODIGOS));
    resultadoDialogo = undefined;
    abrir = jasmine
      .createSpy('open')
      .and.callFake(() => ({ afterClosed: () => of(resultadoDialogo) }));
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        {
          provide: Cuenta2faService,
          useValue: {
            estado,
            configurar,
            activar,
            desactivar,
            regenerarCodigos,
          },
        },
        { provide: MatDialog, useValue: { open: abrir } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(CuentaSeguridadComponent);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;
  const boton = (f: { nativeElement: unknown }, texto: string) =>
    Array.from(el(f).querySelectorAll('button')).find((b) =>
      b.textContent?.includes(texto),
    ) as HTMLButtonElement | undefined;
  const escribir = (f: { nativeElement: unknown }, valor: string) => {
    const campo = el(f).querySelector('input') as HTMLInputElement;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
  };
  const enviar = async (f: {
    nativeElement: unknown;
    whenStable(): Promise<unknown>;
    detectChanges(): void;
  }) => {
    el(f).querySelector('form')?.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
  };

  it('sin 2FA ofrece activarla', async () => {
    const f = await crear();
    expect(el(f).textContent).toContain('no está activa');
    expect(boton(f, 'Activar la verificación en dos pasos')).toBeDefined();
    expect(boton(f, 'Desactivar')).toBeUndefined();
  });

  it('con 2FA muestra los códigos de respaldo que quedan y permite regenerar o desactivar', async () => {
    const f = await crear({ activo: true, codigosRespaldoRestantes: 7 });
    expect(el(f).textContent).toContain('activa');
    expect(el(f).textContent).toContain('7');
    expect(boton(f, 'Generar códigos nuevos')).toBeDefined();
    expect(boton(f, 'Desactivar')).toBeDefined();
  });

  it('un 403 (no es el dueño) se explica con un texto claro, sin acciones', async () => {
    const f = await crear(new HttpErrorResponse({ status: 403 }));
    expect(el(f).textContent).toContain(TEXTO_SOLO_DUENO);
    expect(boton(f, 'Activar')).toBeUndefined();
    expect(aviso.errorApi).not.toHaveBeenCalled();
  });

  it('activar: clave → QR → primer código → los códigos de respaldo, una sola vez', async () => {
    const f = await crear();
    boton(f, 'Activar la verificación en dos pasos')?.click();
    f.detectChanges();
    expect(el(f).textContent).toContain('cerrarán las sesiones');
    escribir(f, 'Clave1234');
    await enviar(f);
    expect(configurar).toHaveBeenCalledOnceWith('Clave1234');
    expect(
      (el(f).querySelector('img') as HTMLImageElement).getAttribute('src'),
    ).toBe(QR);

    escribir(f, '123456');
    await enviar(f);
    expect(activar).toHaveBeenCalledOnceWith('123456');
    expect(el(f).querySelectorAll('.codigos-item').length).toBe(10);
    expect(el(f).querySelector('img')).toBeNull();
    // «Continuar» solo con la casilla.
    expect(boton(f, 'Continuar')?.disabled).toBeTrue();
    (el(f).querySelector('input[type=checkbox]') as HTMLInputElement).click();
    f.detectChanges();
    expect(boton(f, 'Continuar')?.disabled).toBeFalse();
    boton(f, 'Continuar')?.click();
    await f.whenStable();
    f.detectChanges();
    expect(estado).toHaveBeenCalledTimes(2);
    expect(el(f).querySelector('.codigos-item')).toBeNull();
  });

  it('una contraseña incorrecta se avisa y no pasa al QR', async () => {
    const f = await crear();
    const error = new HttpErrorResponse({ status: 400 });
    configurar.and.returnValue(throwError(() => error));
    boton(f, 'Activar la verificación en dos pasos')?.click();
    f.detectChanges();
    escribir(f, 'mala');
    await enviar(f);
    expect(aviso.errorApi).toHaveBeenCalledOnceWith(
      error,
      'No se pudo preparar la verificación',
    );
    expect(el(f).querySelector('img')).toBeNull();
    expect((el(f).querySelector('input') as HTMLInputElement).value).toBe('');
  });

  it('un código malo se avisa, se vacía el campo y sigue el QR', async () => {
    const f = await crear();
    boton(f, 'Activar la verificación en dos pasos')?.click();
    f.detectChanges();
    escribir(f, 'Clave1234');
    await enviar(f);
    const error = new HttpErrorResponse({ status: 400 });
    activar.and.returnValue(throwError(() => error));
    escribir(f, '000000');
    await enviar(f);
    expect(aviso.errorApi).toHaveBeenCalledWith(error, 'No se pudo activar');
    expect(el(f).querySelector('img')).not.toBeNull();
    expect((el(f).querySelector('input') as HTMLInputElement).value).toBe('');
  });

  it('un código que no son 6 dígitos no se envía', async () => {
    const f = await crear();
    boton(f, 'Activar la verificación en dos pasos')?.click();
    f.detectChanges();
    escribir(f, 'Clave1234');
    await enviar(f);
    escribir(f, '12ab');
    await enviar(f);
    expect(activar).not.toHaveBeenCalled();
  });

  it('desactivar pide clave y código, y al confirmar avisa y recarga el estado', async () => {
    const f = await crear({ activo: true, codigosRespaldoRestantes: 5 });
    resultadoDialogo = { valor: respuestaSesion() };
    boton(f, 'Desactivar')?.click();
    await f.whenStable();
    const data = abrir.calls.mostRecent().args[1].data;
    expect(data.peligro).toBeTrue();
    data.ejecutar('Clave1234', '123456').subscribe();
    expect(desactivar).toHaveBeenCalledOnceWith('Clave1234', '123456');
    expect(aviso.exito).toHaveBeenCalled();
    expect(estado).toHaveBeenCalledTimes(2);
  });

  it('cancelar el diálogo no cambia nada', async () => {
    const f = await crear({ activo: true, codigosRespaldoRestantes: 5 });
    boton(f, 'Desactivar')?.click();
    await f.whenStable();
    expect(aviso.exito).not.toHaveBeenCalled();
    expect(estado).toHaveBeenCalledTimes(1);
  });

  it('regenerar muestra los códigos nuevos con la casilla de «guardé»', async () => {
    const f = await crear({ activo: true, codigosRespaldoRestantes: 2 });
    resultadoDialogo = { valor: CODIGOS };
    boton(f, 'Generar códigos nuevos')?.click();
    await f.whenStable();
    f.detectChanges();
    abrir.calls
      .mostRecent()
      .args[1].data.ejecutar('Clave1234', 'ABCDE-FGHJK')
      .subscribe();
    expect(regenerarCodigos).toHaveBeenCalledOnceWith(
      'Clave1234',
      'ABCDE-FGHJK',
    );
    expect(el(f).querySelectorAll('.codigos-item').length).toBe(10);
    expect(boton(f, 'Continuar')?.disabled).toBeTrue();
  });
});

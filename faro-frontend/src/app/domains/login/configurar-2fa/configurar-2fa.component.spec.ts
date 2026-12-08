import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { respuestaSesion } from '../../../../testing/sesion-prueba';
import { AuthService } from '@services/auth/auth.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { Configurar2faComponent } from './configurar-2fa.component';

const QR =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHvT+vQAAAABJRU5ErkJggg==';
const DATOS = {
  qr: QR,
  uri: 'otpauth://totp/FARO:ana?secret=JBSWY3DPEHPK3PXP',
  claveManual: 'JBSW Y3DP EHPK 3PXP',
};
const CODIGOS = Array.from({ length: 10 }, (_, i) => `AAAA${i}-BBBB${i}`);

describe('Configurar2faComponent', () => {
  let configurar2fa: jasmine.Spy;
  let verificar2fa: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;
  let terminado: jasmine.Spy;
  let volver: jasmine.Spy;

  function crear() {
    configurar2fa = jasmine
      .createSpy('configurar2fa')
      .and.returnValue(of(DATOS));
    verificar2fa = jasmine.createSpy('verificar2fa');
    aviso = jasmine.createSpyObj('AvisoService', [
      'error',
      'errorApi',
      'exito',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: AuthService, useValue: { configurar2fa, verificar2fa } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
  }

  async function abrir() {
    const fixture = TestBed.createComponent(Configurar2faComponent);
    terminado = jasmine.createSpy('terminado');
    volver = jasmine.createSpy('volver');
    fixture.componentInstance.terminado.subscribe(terminado);
    fixture.componentInstance.volver.subscribe(volver);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;
  const activar = async (
    f: Awaited<ReturnType<typeof abrir>>,
    codigo = '123456',
  ) => {
    const campo = el(f).querySelector('input.cifra') as HTMLInputElement;
    campo.value = codigo;
    campo.dispatchEvent(new Event('input'));
    el(f).querySelector('form')?.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    crear();
  });

  it('llama a configurar2fa una sola vez al abrirse', async () => {
    await abrir();
    expect(configurar2fa).toHaveBeenCalledTimes(1);
  });

  it('el QR llega al src de la imagen (el sanitizador acepta la data URL)', async () => {
    const fixture = await abrir();
    const img = el(fixture).querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe(QR);
    expect(img.getAttribute('alt')).toContain('QR');
  });

  it('la clave manual está detrás del enlace y se puede copiar', async () => {
    const fixture = await abrir();
    expect(el(fixture).textContent).not.toContain(DATOS.claveManual);
    const alternar = el(fixture).querySelector(
      '.qr-alternar',
    ) as HTMLButtonElement;
    alternar.click();
    fixture.detectChanges();
    expect(el(fixture).textContent).toContain(DATOS.claveManual);
    expect(alternar.getAttribute('aria-expanded')).toBe('true');
  });

  it('el primer código activa y muestra los 10 códigos de respaldo, sin salir', async () => {
    verificar2fa.and.returnValue(
      of({ ...respuestaSesion(), codigosRespaldo: CODIGOS }),
    );
    const fixture = await abrir();
    await activar(fixture);
    expect(verificar2fa).toHaveBeenCalledOnceWith('123456');
    expect(el(fixture).querySelectorAll('.codigos-item').length).toBe(10);
    expect(el(fixture).querySelector('img')).toBeNull();
    expect(terminado).not.toHaveBeenCalled();
  });

  it('«Continuar» solo funciona con la casilla «Guardé mis códigos»', async () => {
    verificar2fa.and.returnValue(
      of({ ...respuestaSesion(), codigosRespaldo: CODIGOS }),
    );
    const fixture = await abrir();
    await activar(fixture);
    const continuar = Array.from(el(fixture).querySelectorAll('button')).find(
      (b) => b.textContent?.includes('Continuar'),
    ) as HTMLButtonElement;
    expect(continuar.disabled).toBeTrue();
    const casilla = el(fixture).querySelector(
      'input[type=checkbox]',
    ) as HTMLInputElement;
    casilla.click();
    fixture.detectChanges();
    expect(continuar.disabled).toBeFalse();
    continuar.click();
    expect(terminado).toHaveBeenCalledTimes(1);
  });

  it('un 409 al activar avisa y vuelve a la clave', async () => {
    const error = new HttpErrorResponse({ status: 409 });
    verificar2fa.and.returnValue(throwError(() => error));
    const fixture = await abrir();
    await activar(fixture);
    expect(aviso.errorApi).toHaveBeenCalledWith(error, 'No se pudo activar');
    expect(volver).toHaveBeenCalledTimes(1);
  });

  it('un 409 al configurar (ya activa) vuelve a la clave', async () => {
    configurar2fa.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );
    await abrir();
    expect(volver).toHaveBeenCalledTimes(1);
  });

  it('un código malo (401) avisa, vacía el campo y no sale del paso', async () => {
    verificar2fa.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 401 })),
    );
    const fixture = await abrir();
    await activar(fixture);
    const campo = el(fixture).querySelector('input.cifra') as HTMLInputElement;
    expect(campo.value).toBe('');
    expect(volver).not.toHaveBeenCalled();
    expect(terminado).not.toHaveBeenCalled();
  });

  it('nunca escribe el secreto, la uri ni los códigos en el almacenamiento del navegador', async () => {
    verificar2fa.and.returnValue(
      of({ ...respuestaSesion(), codigosRespaldo: CODIGOS }),
    );
    const fixture = await abrir();
    await activar(fixture);
    const todo =
      JSON.stringify({ ...localStorage }) +
      JSON.stringify({ ...sessionStorage });
    expect(todo).not.toContain('JBSW');
    expect(todo).not.toContain('otpauth');
    expect(todo).not.toContain('AAAA0');
  });
});

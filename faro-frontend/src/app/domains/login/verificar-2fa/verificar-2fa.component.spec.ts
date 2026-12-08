import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { respuestaSesion } from '../../../../testing/sesion-prueba';
import { AuthService } from '@services/auth/auth.service';
import { AvisoService } from '@services/sistema/aviso.service';
import {
  codigoParaEnviar,
  Verificar2faComponent,
} from './verificar-2fa.component';

describe('Verificar2faComponent', () => {
  let verificar2fa: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;
  let terminado: jasmine.Spy;
  let volver: jasmine.Spy;

  function crear() {
    verificar2fa = jasmine.createSpy('verificar2fa');
    aviso = jasmine.createSpyObj('AvisoService', ['error', 'errorApi']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: AuthService, useValue: { verificar2fa } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const fixture = TestBed.createComponent(Verificar2faComponent);
    terminado = jasmine.createSpy('terminado');
    volver = jasmine.createSpy('volver');
    fixture.componentInstance.terminado.subscribe(terminado);
    fixture.componentInstance.volver.subscribe(volver);
    fixture.detectChanges();
    return fixture;
  }

  const el = (f: ReturnType<typeof crear>) => f.nativeElement as HTMLElement;
  const campo = (f: ReturnType<typeof crear>) =>
    el(f).querySelector('input') as HTMLInputElement;
  const escribir = (f: ReturnType<typeof crear>, texto: string) => {
    campo(f).value = texto;
    campo(f).dispatchEvent(new Event('input'));
  };
  const enviar = async (f: ReturnType<typeof crear>) => {
    el(f).querySelector('form')?.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
  };
  const boton = (f: ReturnType<typeof crear>, texto: string) =>
    Array.from(el(f).querySelectorAll('button')).find((b) =>
      b.textContent?.includes(texto),
    ) as HTMLButtonElement;

  it('enfoca el campo al abrirse y pide teclado numérico de 6 dígitos', () => {
    const fixture = crear();
    expect(document.activeElement).toBe(campo(fixture));
    expect(campo(fixture).getAttribute('inputmode')).toBe('numeric');
    expect(campo(fixture).getAttribute('maxlength')).toBe('6');
    expect(campo(fixture).getAttribute('autocomplete')).toBe('one-time-code');
  });

  it('con un código válido llama a la API y avisa que terminó', async () => {
    const fixture = crear();
    verificar2fa.and.returnValue(of(respuestaSesion()));
    escribir(fixture, '123456');
    await enviar(fixture);
    expect(verificar2fa).toHaveBeenCalledOnceWith('123456');
    expect(terminado).toHaveBeenCalledTimes(1);
  });

  it('con un código mal formado no llama a la API', async () => {
    const fixture = crear();
    escribir(fixture, '12ab');
    await enviar(fixture);
    expect(verificar2fa).not.toHaveBeenCalled();
    expect(el(fixture).textContent).toContain('El código tiene 6 dígitos');
  });

  it('el enlace cambia a código de respaldo (etiqueta y formato) y de vuelta', async () => {
    const fixture = crear();
    boton(fixture, 'Usar un código de respaldo').click();
    fixture.detectChanges();
    expect(el(fixture).textContent).toContain('Código de respaldo');
    expect(campo(fixture).getAttribute('inputmode')).toBe('text');
    verificar2fa.and.returnValue(of(respuestaSesion()));
    escribir(fixture, 'ABCDE-FGHJK');
    await enviar(fixture);
    expect(verificar2fa).toHaveBeenCalledOnceWith('ABCDE-FGHJK');
    boton(fixture, 'Usar el código de la app').click();
    fixture.detectChanges();
    expect(campo(fixture).getAttribute('inputmode')).toBe('numeric');
    expect(campo(fixture).value).toBe('');
  });

  it('un 401 muestra el aviso del backend, vacía el campo y deja el foco', async () => {
    const fixture = crear();
    const error = new Error('Credenciales inválidas');
    verificar2fa.and.returnValue(throwError(() => error));
    escribir(fixture, '123456');
    await enviar(fixture);
    expect(aviso.errorApi).toHaveBeenCalledOnceWith(
      error,
      'No se pudo verificar',
    );
    expect(campo(fixture).value).toBe('');
    expect(document.activeElement).toBe(campo(fixture));
    expect(terminado).not.toHaveBeenCalled();
  });

  it('mientras envía, el botón se deshabilita y no reenvía', async () => {
    const fixture = crear();
    const respuesta = new Subject<ReturnType<typeof respuestaSesion>>();
    verificar2fa.and.returnValue(respuesta);
    escribir(fixture, '123456');
    el(fixture).querySelector('form')?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(boton(fixture, 'Verificando').disabled).toBeTrue();
    el(fixture).querySelector('form')?.dispatchEvent(new Event('submit'));
    expect(verificar2fa).toHaveBeenCalledTimes(1);
    respuesta.next(respuestaSesion());
    respuesta.complete();
    await fixture.whenStable();
  });

  it('«Volver a ingresar» está siempre visible y avisa', () => {
    const fixture = crear();
    boton(fixture, 'Volver a ingresar').click();
    expect(volver).toHaveBeenCalledTimes(1);
    expect(el(fixture).textContent).toContain('vence a los 5 minutos');
  });

  it('codigoParaEnviar quita los espacios y deja lo demás al backend', () => {
    expect(codigoParaEnviar(' 123 456 ')).toBe('123456');
    expect(codigoParaEnviar('abcde-fghjk')).toBe('abcde-fghjk');
  });
});

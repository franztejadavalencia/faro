import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { negocioDePrueba } from '../../../../testing/negocio-admin-prueba';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { PlataformaService } from '../services/plataforma.service';
import {
  AccionNegocio,
  AccionNegocioDialogComponent,
  TEXTO_CLAVE_DUDOSA,
} from './accion-negocio-dialog.component';

const CLAVE = 'a1b2c3d4e5f6';
const fallo = (status: number) =>
  throwError(() => new HttpErrorResponse({ status }));

interface Interno {
  form: AccionNegocioDialogComponent['form'];
  claveTemporal: () => string | null;
  enviar(): Promise<void>;
  cancelar(): void;
}

describe('AccionNegocioDialogComponent', () => {
  let plataforma: jasmine.SpyObj<PlataformaService>;
  let aviso: jasmine.SpyObj<AvisoService>;
  let close: jasmine.Spy;
  const sesion = signal<object | null>({});

  function crear(accion: AccionNegocio) {
    sesion.set({});
    plataforma = jasmine.createSpyObj('PlataformaService', [
      'suspender',
      'activar',
      'restablecerClave',
      'desbloquear',
      'restablecer2fa',
    ]);
    plataforma.suspender.and.returnValue(of(negocioDePrueba()));
    plataforma.activar.and.returnValue(of(negocioDePrueba()));
    plataforma.restablecerClave.and.returnValue(of({ claveTemporal: CLAVE }));
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
      'advertencia',
    ]);
    close = jasmine.createSpy('close');
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: PlataformaService, useValue: plataforma },
        { provide: AvisoService, useValue: aviso },
        { provide: SessionService, useValue: { sesion } },
        { provide: MatDialogRef, useValue: { close } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: { accion, negocio: negocioDePrueba() },
        },
      ],
    });
    const f = TestBed.createComponent(AccionNegocioDialogComponent);
    f.detectChanges();
    return { f, c: f.componentInstance as unknown as Interno };
  }
  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;
  const boton = (f: { nativeElement: unknown }, texto: string) =>
    Array.from(el(f).querySelectorAll('button')).find((b) =>
      b.textContent?.includes(texto),
    ) as HTMLButtonElement;

  it('suspender exige un motivo que no sea solo espacios', async () => {
    const { c } = crear('SUSPENDER');
    await c.enviar();
    c.form.patchValue({ motivo: '   ' });
    await c.enviar();
    expect(plataforma.suspender).not.toHaveBeenCalled();
    c.form.patchValue({ motivo: '  Impago  ' });
    await c.enviar();
    expect(plataforma.suspender).toHaveBeenCalledOnceWith(1, 'Impago');
    expect(close).toHaveBeenCalledOnceWith(true);
  });

  it('activar va sin motivo y no pide código', async () => {
    const { f, c } = crear('ACTIVAR');
    expect(el(f).querySelector('input')).toBeNull();
    await c.enviar();
    expect(plataforma.activar).toHaveBeenCalledOnceWith(1, undefined);
  });

  it('el código se pide como de un solo uso y avisa que debe ser nuevo', () => {
    const { f } = crear('RESTABLECER_CLAVE');
    const campo = el(f).querySelector('input') as HTMLInputElement;
    expect(campo.getAttribute('autocomplete')).toBe('one-time-code');
    expect(el(f).textContent).toContain('no sirve otra vez');
  });

  for (const status of [400, 429]) {
    it(`un ${status} deja el diálogo abierto, con el motivo y sin el código`, async () => {
      const { c } = crear('RESTABLECER_CLAVE');
      plataforma.restablecerClave.and.returnValue(fallo(status));
      c.form.patchValue({ motivo: 'Olvido', codigo: '000000' });
      await c.enviar();
      expect(close).not.toHaveBeenCalled();
      expect(c.form.getRawValue()).toEqual({ motivo: 'Olvido', codigo: '' });
      c.cancelar();
      expect(close).toHaveBeenCalledOnceWith(true);
    });
  }

  it('un 409 cierra para que la lista se vuelva a pedir', async () => {
    const { c } = crear('ACTIVAR');
    plataforma.activar.and.returnValue(fallo(409));
    await c.enviar();
    expect(close).toHaveBeenCalledOnceWith(true);
    expect(aviso.advertencia).not.toHaveBeenCalled();
  });

  it('sin respuesta al restablecer la clave, avisa que pudo haber cambiado', async () => {
    const { c } = crear('RESTABLECER_CLAVE');
    plataforma.restablecerClave.and.returnValue(fallo(0));
    c.form.patchValue({ codigo: '123456' });
    await c.enviar();
    expect(aviso.advertencia).toHaveBeenCalledOnceWith(TEXTO_CLAVE_DUDOSA);
    expect(close).toHaveBeenCalledOnceWith(true);
  });

  it('cancelar sin haber llamado cierra con false', () => {
    const { c } = crear('SUSPENDER');
    c.cancelar();
    expect(close).toHaveBeenCalledOnceWith(false);
  });

  describe('la clave temporal', () => {
    async function conClave() {
      const creado = crear('RESTABLECER_CLAVE');
      creado.c.form.patchValue({ codigo: ' 123456 ' });
      await creado.c.enviar();
      creado.f.detectChanges();
      return creado;
    }

    it('se muestra como texto, no en un campo, y no pasa por los avisos', async () => {
      const { f } = await conClave();
      expect(plataforma.restablecerClave).toHaveBeenCalledOnceWith(
        1,
        '123456',
        undefined,
      );
      expect(el(f).querySelector('.accion-clave')?.textContent).toContain(
        CLAVE,
      );
      expect(el(f).querySelector('input:not([type="checkbox"])')).toBeNull();
      expect(el(f).querySelector('form')).toBeNull();
      const avisos = [
        aviso.exito,
        aviso.error,
        aviso.errorApi,
        aviso.advertencia,
      ].flatMap((s) => s.calls.allArgs());
      expect(JSON.stringify(avisos)).not.toContain(CLAVE);
    });

    it('no se cierra sin la casilla; con ella se cierra y se borra', async () => {
      const { f, c } = await conClave();
      expect(boton(f, 'Cerrar').disabled).toBeTrue();
      boton(f, 'Cerrar').click();
      expect(close).not.toHaveBeenCalled();
      (
        el(f).querySelector('input[type="checkbox"]') as HTMLInputElement
      ).click();
      f.detectChanges();
      boton(f, 'Cerrar').click();
      expect(close).toHaveBeenCalledOnceWith(true);
      expect(c.claveTemporal()).toBeNull();
    });

    it('copia al portapapeles', async () => {
      const escribir = spyOn(navigator.clipboard, 'writeText').and.resolveTo();
      const { f } = await conClave();
      boton(f, 'Copiar').click();
      await f.whenStable();
      expect(escribir).toHaveBeenCalledOnceWith(CLAVE);
    });

    it('si no se puede copiar, dice que la copie a mano', async () => {
      spyOn(navigator.clipboard, 'writeText').and.rejectWith(new Error('no'));
      const { f } = await conClave();
      boton(f, 'Copiar').click();
      await f.whenStable();
      f.detectChanges();
      expect(el(f).textContent).toContain('Cópiela a mano');
      expect(aviso.error).not.toHaveBeenCalled();
    });

    it('si la sesión se cierra, el diálogo se cierra y la descarta', async () => {
      const { f, c } = await conClave();
      sesion.set(null);
      f.detectChanges();
      expect(close).toHaveBeenCalled();
      expect(c.claveTemporal()).toBeNull();
    });
  });
});

import { Clipboard } from '@angular/cdk/clipboard';
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { ALFABETO_CLAVE } from '../../utils/clave-temporal.util';
import { AvisoService } from '@services/sistema/aviso.service';
import { ClaveTemporalComponent } from './clave-temporal.component';

describe('ClaveTemporalComponent', () => {
  function crear(copiado = true) {
    const copy = jasmine.createSpy('copy').and.returnValue(copiado);
    const aviso = jasmine.createSpyObj('AvisoService', ['exito', 'error']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: Clipboard, useValue: { copy } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const fixture = TestBed.createComponent(ClaveTemporalComponent);
    const control = new FormControl('', { nonNullable: true });
    fixture.componentRef.setInput('control', control);
    fixture.detectChanges();
    return { fixture, control, copy, aviso };
  }
  const boton = (f: { nativeElement: unknown }, texto: string) =>
    Array.from(
      (f.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find(
      (b) =>
        b.textContent?.includes(texto) ||
        b.getAttribute('aria-label')?.includes(texto),
    ) as HTMLButtonElement;
  const campo = (f: { nativeElement: unknown }) =>
    (f.nativeElement as HTMLElement).querySelector('input') as HTMLInputElement;

  it('nace oculta, sin autocompletar con la clave del navegador', () => {
    const { fixture } = crear();
    expect(campo(fixture).type).toBe('password');
    expect(campo(fixture).getAttribute('autocomplete')).toBe('new-password');
  });

  it('«Generar» pone una clave válida y la muestra', () => {
    const { fixture, control } = crear();
    boton(fixture, 'Generar').click();
    fixture.detectChanges();
    expect(control.value.length).toBe(12);
    for (const c of control.value) expect(ALFABETO_CLAVE).toContain(c);
    expect(campo(fixture).type).toBe('text');
    expect(control.dirty).toBeTrue();
  });

  it('mostrar y ocultar alterna el tipo del campo', () => {
    const { fixture } = crear();
    boton(fixture, 'Mostrar clave').click();
    fixture.detectChanges();
    expect(campo(fixture).type).toBe('text');
    boton(fixture, 'Ocultar clave').click();
    fixture.detectChanges();
    expect(campo(fixture).type).toBe('password');
  });

  it('copia la clave sin pasarla por el aviso', () => {
    const { fixture, control, copy, aviso } = crear();
    control.setValue('Clave1234');
    fixture.detectChanges();
    boton(fixture, 'Copiar').click();
    expect(copy).toHaveBeenCalledOnceWith('Clave1234');
    expect(aviso.exito).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(aviso.exito.calls.allArgs())).not.toContain(
      'Clave1234',
    );
  });

  it('sin clave, «Copiar» está deshabilitado', () => {
    const { fixture } = crear();
    expect(boton(fixture, 'Copiar').disabled).toBeTrue();
  });
});

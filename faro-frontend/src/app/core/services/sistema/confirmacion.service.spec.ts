import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';

import { ConfirmacionService } from './confirmacion.service';

describe('ConfirmacionService (SPEC-44 D)', () => {
  let servicio: ConfirmacionService;
  const botones = () =>
    Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        'app-confirmar-dialog button',
      ),
    );
  const texto = () =>
    document.querySelector('app-confirmar-dialog')?.textContent ?? '';

  /** El diálogo se dibuja en el siguiente ciclo de detección de cambios. */
  const abierto = async () => {
    await new Promise((r) => setTimeout(r));
    TestBed.inject(ApplicationRef).tick();
    await new Promise((r) => setTimeout(r));
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSinAnimaciones()] });
    servicio = TestBed.inject(ConfirmacionService);
  });
  afterEach(() => TestBed.inject(MatDialog).closeAll());

  const datos = (extra = {}) => ({
    titulo: 'CONFIRMACIÓN',
    mensaje: 'x'.repeat(500) + '\nSegunda línea',
    textoAceptar: 'Aceptar',
    textoCancelar: 'Cancelar',
    ...extra,
  });

  it('muestra un mensaje largo completo y «Aceptar» devuelve true', async () => {
    const respuesta = servicio.confirmar(datos());
    await abierto();
    expect(texto()).toContain('x'.repeat(500));
    expect(texto()).toContain('Segunda línea');
    botones()
      .find((b) => b.textContent?.includes('Aceptar'))!
      .click();
    expect(await respuesta).toBeTrue();
  });

  it('«Cancelar» devuelve false', async () => {
    const respuesta = servicio.confirmar(datos());
    await abierto();
    botones()
      .find((b) => b.textContent?.includes('Cancelar'))!
      .click();
    expect(await respuesta).toBeFalse();
  });

  it('Esc cancela', async () => {
    const respuesta = servicio.confirmar(datos());
    await abierto();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(await respuesta).toBeFalse();
  });

  it('con peligro el botón de aceptar usa boton-form-peligro (--faro-perdida)', async () => {
    void servicio.confirmar(datos({ peligro: true }));
    await abierto();
    const aceptar = botones().find((b) => b.textContent?.includes('Aceptar'))!;
    expect(aceptar.classList).toContain('boton-form-peligro');
    expect(aceptar.classList).not.toContain('boton-form-aceptar');
  });

  it('el orden es el de los formularios: Aceptar primero, Cancelar después', async () => {
    void servicio.confirmar(datos());
    await abierto();
    const textos = botones().map((b) => b.textContent?.trim());
    expect(textos).toEqual(['Aceptar', 'Cancelar']);
    expect(botones()[0].classList).toContain('boton-form-aceptar');
    expect(botones()[1].classList).toContain('boton-form-cancelar');
  });

  it('el foco inicial va en Cancelar: un Enter apurado no confirma', async () => {
    void servicio.confirmar(datos({ peligro: true }));
    await abierto();
    const cancelar = botones().find((b) =>
      b.textContent?.includes('Cancelar'),
    )!;
    expect(cancelar.hasAttribute('cdkfocusinitial')).toBeTrue();
    expect(document.activeElement).toBe(cancelar);
  });

  it('sin peligro el botón de aceptar usa boton-form-aceptar', async () => {
    void servicio.confirmar(datos({ peligro: false }));
    await abierto();
    const aceptar = botones().find((b) => b.textContent?.includes('Aceptar'))!;
    expect(aceptar.classList).toContain('boton-form-aceptar');
    expect(aceptar.classList).not.toContain('boton-form-peligro');
  });

  it('sin textoCancelar usa «Cancelar» del MsgService', async () => {
    const respuesta = servicio.confirmar({
      titulo: 'Anular venta',
      mensaje: '¿Anular la venta?',
      textoAceptar: 'Anular',
      peligro: true,
    });
    await abierto();
    const textos = botones().map((b) => b.textContent?.trim());
    expect(textos).toEqual(['Anular', 'Cancelar']);
    botones()[1].click();
    expect(await respuesta).toBeFalse();
  });
});

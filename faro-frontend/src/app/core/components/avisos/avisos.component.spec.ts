import { OverlayContainer } from '@angular/cdk/overlay';
import { HttpErrorResponse } from '@angular/common/http';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AvisoService } from '@services/sistema/aviso.service';
import { provideAvisos } from './avisos.component';

describe('AvisosComponent (en el overlay)', () => {
  let aviso: AvisoService;
  let contenedor: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideAvisos()],
    });
    aviso = TestBed.inject(AvisoService);
    contenedor = TestBed.inject(OverlayContainer).getContainerElement();
  });
  afterEach(() => TestBed.resetTestingModule());

  async function dibujar(): Promise<string> {
    TestBed.inject(ApplicationRef).tick();
    await TestBed.inject(ApplicationRef).whenStable();
    return contenedor.textContent ?? '';
  }

  it('un error de 300 caracteres se lee completo y trae «Copiar» y el Nº corto', async () => {
    const largo = 'a'.repeat(300);
    aviso.errorApi(
      new HttpErrorResponse({
        status: 400,
        error: { message: largo, idSolicitud: 'a1b2c3d4-5e6f-7a8b' },
      }),
      'No se pudo guardar el producto',
    );
    const texto = await dibujar();
    expect(texto).toContain(largo);
    expect(texto).toContain('No se pudo guardar el producto');
    expect(texto).toContain('Nº de solicitud: a1b2c3d4');
    expect(texto).not.toContain('a1b2c3d4-5e6f');
    expect(texto).toContain('Copiar');
    expect(contenedor.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('un arreglo de mensajes se ve como lista', async () => {
    aviso.errorApi(
      new HttpErrorResponse({
        status: 400,
        error: { message: ['uno', 'dos'] },
      }),
    );
    await dibujar();
    expect(contenedor.querySelectorAll('.aviso-texto li').length).toBe(2);
  });

  it('un éxito no trae «Copiar» y se anuncia como estado', async () => {
    aviso.exito('Guardado');
    const texto = await dibujar();
    expect(texto).toContain('Guardado');
    expect(texto).not.toContain('Copiar');
    expect(contenedor.querySelector('[role="status"]')).not.toBeNull();
  });

  it('apila los avisos y «Cerrar» quita solo ese', async () => {
    aviso.error('uno');
    aviso.error('dos');
    await dibujar();
    expect(contenedor.querySelectorAll('.aviso').length).toBe(2);
    (contenedor.querySelector('.aviso-cerrar') as HTMLButtonElement).click();
    const texto = await dibujar();
    expect(contenedor.querySelectorAll('.aviso').length).toBe(1);
    expect(texto).toContain('dos');
  });

  it('el overlay de avisos queda encima de los diálogos y sin bloquear clics', async () => {
    aviso.info('x');
    await dibujar();
    const panel = contenedor.querySelector('.faro-avisos-panel') as HTMLElement;
    expect(panel.style.pointerEvents).toBe('none');
    expect((panel.parentElement as HTMLElement).style.zIndex).toBe('1100');
  });
});

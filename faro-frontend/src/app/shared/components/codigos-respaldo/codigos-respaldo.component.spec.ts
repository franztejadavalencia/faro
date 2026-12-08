import { Clipboard } from '@angular/cdk/clipboard';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { AvisoService } from '@services/sistema/aviso.service';
import {
  CodigosRespaldoComponent,
  NOMBRE_ARCHIVO_CODIGOS,
} from './codigos-respaldo.component';

const CODIGOS = ['AAAAA-BBBBB', 'CCCCC-DDDDD', 'EEEEE-FFFFF'];

@Component({
  imports: [CodigosRespaldoComponent],
  template: `@if (visible()) {
    <app-codigos-respaldo
      [codigos]="codigos"
      (confirmado)="eventos.push($event)"
    />
  }`,
})
class AnfitrionComponent {
  readonly visible = signal(true);
  readonly codigos = CODIGOS;
  readonly eventos: boolean[] = [];
}

describe('CodigosRespaldoComponent', () => {
  let copy: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear() {
    copy = jasmine.createSpy('copy').and.returnValue(true);
    aviso = jasmine.createSpyObj('AvisoService', ['exito', 'error']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: Clipboard, useValue: { copy } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const fixture = TestBed.createComponent(AnfitrionComponent);
    fixture.detectChanges();
    return fixture;
  }

  const boton = (f: ReturnType<typeof crear>, texto: string) =>
    Array.from(
      (f.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((b) => b.textContent?.includes(texto)) as HTMLButtonElement;

  /**
   * Los `beforeunload` que el componente tiene puestos en `window`. No se despacha un evento real:
   * Karma escucha `beforeunload` y lo toma por una recarga de la página.
   */
  let activos: Set<EventListenerOrEventListenerObject>;
  beforeEach(() => {
    activos = new Set();
    const agregar = window.addEventListener.bind(window);
    const quitar = window.removeEventListener.bind(window);
    spyOn(window, 'addEventListener').and.callFake(((
      tipo: string,
      oyente: EventListenerOrEventListenerObject,
      opciones?: boolean | AddEventListenerOptions,
    ) => {
      if (tipo === 'beforeunload') activos.add(oyente);
      else agregar(tipo, oyente, opciones);
    }) as typeof window.addEventListener);
    spyOn(window, 'removeEventListener').and.callFake(((
      tipo: string,
      oyente: EventListenerOrEventListenerObject,
      opciones?: boolean | EventListenerOptions,
    ) => {
      if (tipo === 'beforeunload') activos.delete(oyente);
      else quitar(tipo, oyente, opciones);
    }) as typeof window.removeEventListener);
  });

  const hayAvisoAlSalir = (): boolean => {
    // El oyente puesto debe cancelar la salida.
    const evento = new Event('beforeunload', { cancelable: true });
    activos.forEach((o) => (o as (e: Event) => void)(evento));
    return activos.size > 0 && evento.defaultPrevented;
  };

  it('lista los códigos', () => {
    const fixture = crear();
    const items = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.codigos-item',
    );
    expect(Array.from(items).map((i) => i.textContent?.trim())).toEqual(
      CODIGOS,
    );
  });

  it('«Copiar todos» copia uno por línea', () => {
    const fixture = crear();
    boton(fixture, 'Copiar todos').click();
    expect(copy).toHaveBeenCalledOnceWith(CODIGOS.join('\n'));
    expect(aviso.exito).toHaveBeenCalled();
  });

  it('si el portapapeles falla, avisa del error', () => {
    const fixture = crear();
    copy.and.returnValue(false);
    boton(fixture, 'Copiar todos').click();
    expect(aviso.error).toHaveBeenCalled();
  });

  it('descargar crea un .txt con los códigos y revoca la URL enseguida', async () => {
    const fixture = crear();
    let blob: Blob | undefined;
    spyOn(URL, 'createObjectURL').and.callFake((b) => {
      blob = b as Blob;
      return 'blob:prueba';
    });
    const revocar = spyOn(URL, 'revokeObjectURL');
    let nombre = '';
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (
      this: HTMLAnchorElement,
    ) {
      nombre = this.download;
      expect(revocar).not.toHaveBeenCalled();
    });
    boton(fixture, 'Descargar').click();
    expect(nombre).toBe(NOMBRE_ARCHIVO_CODIGOS);
    expect(nombre).not.toMatch(/ana|usuario/i);
    expect(revocar).toHaveBeenCalledOnceWith('blob:prueba');
    const texto = await blob!.text();
    for (const codigo of CODIGOS) expect(texto).toContain(codigo);
    expect(texto.split('\n').filter((l) => CODIGOS.includes(l))).toEqual(
      CODIGOS,
    );
  });

  it('la casilla emite el evento y quita el aviso al salir; desmarcarla lo vuelve a poner', () => {
    const fixture = crear();
    expect(hayAvisoAlSalir()).toBeTrue();
    const casilla = (fixture.nativeElement as HTMLElement).querySelector(
      'input[type=checkbox]',
    ) as HTMLInputElement;
    casilla.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.eventos).toEqual([true]);
    expect(hayAvisoAlSalir()).toBeFalse();
    casilla.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.eventos).toEqual([true, false]);
    expect(hayAvisoAlSalir()).toBeTrue();
  });

  it('al destruirse quita el aviso al salir', () => {
    const fixture = crear();
    expect(hayAvisoAlSalir()).toBeTrue();
    fixture.componentInstance.visible.set(false);
    fixture.detectChanges();
    expect(hayAvisoAlSalir()).toBeFalse();
  });
});

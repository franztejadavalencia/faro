import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { mesActualEnLaPaz } from '../../utils/mes.util';
import {
  MESES_ATRAS_POR_DEFECTO,
  SelectorMesComponent,
} from './selector-mes.component';

@Component({
  imports: [SelectorMesComponent],
  template: `<app-selector-mes [(valor)]="mes" [minimo]="minimo()" />`,
})
class AnfitrionComponent {
  mes = signal<string | null>(null);
  minimo = signal<string | null>(null);
}

const texto = (anio: number, mes: number) =>
  `${anio}-${String(mes).padStart(2, '0')}`;

describe('SelectorMesComponent', () => {
  const hoy = mesActualEnLaPaz();
  const actual = texto(hoy.anio, hoy.mes);

  function crear(mes: string | null, minimo: string | null = null) {
    TestBed.configureTestingModule({ providers: [provideSinAnimaciones()] });
    const f = TestBed.createComponent(AnfitrionComponent);
    f.componentInstance.mes.set(mes);
    f.componentInstance.minimo.set(minimo);
    f.detectChanges();
    const selector = f.debugElement.children[0]
      .componentInstance as SelectorMesComponent;
    return { f, selector };
  }
  interface Interno {
    opciones(): { valor: string; etiqueta: string }[];
    lista(): { valor: string }[];
    hayAnterior(): boolean;
    haySiguiente(): boolean;
    anterior(): void;
    siguiente(): void;
    elegir(m: string): void;
  }
  const interno = (s: SelectorMesComponent) => s as unknown as Interno;

  it('sin mes de inicio ofrece 24 meses atrás hasta el mes actual, y no el futuro', () => {
    const { selector } = crear(actual);
    const o = interno(selector).opciones();
    expect(o.length).toBe(MESES_ATRAS_POR_DEFECTO + 1);
    expect(o[o.length - 1].valor).toBe(actual);
    expect(interno(selector).haySiguiente()).toBeFalse();
  });

  it('con mes de inicio, el piso es ese mes (acepta AAAA-MM-DD)', () => {
    const anio = hoy.anio;
    const { selector } = crear(actual, `${anio}-01-01`);
    const o = interno(selector).opciones();
    expect(o[0].valor).toBe(`${anio}-01`);
    expect(o.length).toBe(hoy.mes);
    expect(interno(selector).lista()[0].valor).toBe(actual);
  });

  it('un mes de inicio posterior al actual no deja la lista vacía', () => {
    const { selector } = crear(actual, `${hoy.anio + 1}-01`);
    expect(
      interno(selector)
        .opciones()
        .map((o) => o.valor),
    ).toEqual([actual]);
  });

  it('«mes anterior» y «mes siguiente» mueven el valor y se detienen en los límites', () => {
    const { f, selector } = crear(actual, `${hoy.anio}-01`);
    interno(selector).anterior();
    f.detectChanges();
    const antes = f.componentInstance.mes()!;
    expect(antes < actual).toBeTrue();
    interno(selector).siguiente();
    f.detectChanges();
    expect(f.componentInstance.mes()).toBe(actual);
    // En el tope no hay siguiente.
    interno(selector).siguiente();
    expect(f.componentInstance.mes()).toBe(actual);
    // En el piso no hay anterior.
    f.componentInstance.mes.set(`${hoy.anio}-01`);
    f.detectChanges();
    expect(interno(selector).hayAnterior()).toBeFalse();
    interno(selector).anterior();
    expect(f.componentInstance.mes()).toBe(`${hoy.anio}-01`);
  });

  it('elegir un mes de la lista lo emite', () => {
    const { f, selector } = crear(actual, `${hoy.anio}-01`);
    interno(selector).elegir(`${hoy.anio}-01`);
    expect(f.componentInstance.mes()).toBe(`${hoy.anio}-01`);
  });

  it('un mes fuera del rango (de una URL) se conserva en la lista para que se vea', () => {
    const { selector } = crear('2010-03');
    expect(
      interno(selector)
        .opciones()
        .some((o) => o.valor === '2010-03'),
    ).toBeTrue();
  });

  it('las etiquetas van en español con mayúscula inicial', () => {
    const { selector } = crear(actual);
    const o = interno(selector)
      .opciones()
      .find((x) => x.valor === actual)!;
    expect(o.etiqueta).toMatch(/^[A-ZÁÉÍÓÚ][a-záéíóú]+ de \d{4}$/);
  });
});

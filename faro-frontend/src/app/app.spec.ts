import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DateAdapter } from '@angular/material/core';
import { App } from './app';
import { appConfig } from './app.config';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: appConfig.providers,
    }).compileComponents();
  });

  it('crea la aplicación', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('usa el locale es-BO', () => {
    expect(TestBed.inject(LOCALE_ID)).toBe('es-BO');
  });

  it('formatea las fechas como dd/MM/yyyy con el adaptador de date-fns', () => {
    const adaptador = TestBed.inject(DateAdapter<Date>);
    const fecha = new Date(2026, 0, 5);
    expect(adaptador.format(fecha, 'dd/MM/yyyy')).toBe('05/01/2026');
    expect(adaptador.parse('31/12/2026', 'dd/MM/yyyy')).toEqual(
      new Date(2026, 11, 31),
    );
    expect(adaptador.getMonthNames('long')[0]).toBe('enero');
  });
});

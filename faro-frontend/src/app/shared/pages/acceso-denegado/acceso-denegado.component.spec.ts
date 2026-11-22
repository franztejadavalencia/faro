import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AccesoDenegadoComponent } from './acceso-denegado.component';

describe('AccesoDenegadoComponent', () => {
  it('dice que falta el permiso y ofrece volver al inicio', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(AccesoDenegadoComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Acceso denegado');
    const volver = el.querySelector('a') as HTMLAnchorElement;
    expect(volver.textContent).toContain('Volver al inicio');
    expect(volver.getAttribute('href')).toBe('/');
  });
});

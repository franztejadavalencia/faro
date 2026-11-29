import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { NoEncontradaComponent } from './no-encontrada.component';

describe('NoEncontradaComponent', () => {
  it('dice que la página no existe y ofrece volver al inicio', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(NoEncontradaComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain(
      'Página no encontrada',
    );
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/');
  });
});

import { TestBed } from '@angular/core/testing';
import { appConfig } from '../../app.config';
import { MuestraTema } from './muestra-tema';

describe('MuestraTema', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MuestraTema],
      providers: appConfig.providers,
    }).compileComponents();
  });

  it('muestra la ganancia en púrpura y la pérdida en naranja, con signo', () => {
    const fixture = TestBed.createComponent(MuestraTema);
    fixture.detectChanges();
    const html = fixture.nativeElement as HTMLElement;
    const ganancia = html.querySelector('[data-prueba="ganancia"]');
    const perdida = html.querySelector('[data-prueba="perdida"]');
    expect(ganancia?.classList).toContain('ganancia');
    expect(ganancia?.textContent?.trim().startsWith('+')).toBeTrue();
    expect(perdida?.classList).toContain('perdida');
    expect(perdida?.textContent?.trim().startsWith('−')).toBeTrue();
  });

  it('muestra las cifras con ancho fijo aunque lleven una clase de tipografía', () => {
    document.body.classList.add('mat-typography');
    const fixture = TestBed.createComponent(MuestraTema);
    fixture.detectChanges();
    const cifra = (fixture.nativeElement as HTMLElement).querySelector(
      '.cifra.mat-headline-small',
    ) as HTMLElement;
    expect(getComputedStyle(cifra).fontVariantNumeric).toBe('tabular-nums');
    document.body.classList.remove('mat-typography');
  });

  it('aplica el color de marca al botón principal', () => {
    const fixture = TestBed.createComponent(MuestraTema);
    fixture.detectChanges();
    const boton = (fixture.nativeElement as HTMLElement).querySelector(
      'button[mat-flat-button]',
    ) as HTMLElement;
    expect(getComputedStyle(boton).backgroundColor).toBe('rgb(91, 42, 145)');
  });

  it('usa Material Symbols Outlined en los íconos', () => {
    const fixture = TestBed.createComponent(MuestraTema);
    fixture.detectChanges();
    const icono = (fixture.nativeElement as HTMLElement).querySelector(
      'mat-icon',
    );
    expect(icono?.classList).toContain('material-symbols-outlined');
  });
});

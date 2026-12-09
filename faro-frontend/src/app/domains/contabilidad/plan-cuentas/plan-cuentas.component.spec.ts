import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { CuentaDelPlan } from '../models/contabilidad.model';
import { ContabilidadService } from '../services/contabilidad.service';
import { PlanCuentasComponent } from './plan-cuentas.component';

const cuenta = (
  idCuenta: number,
  codigo: string,
  nombre: string,
  extra: Partial<CuentaDelPlan> = {},
): CuentaDelPlan => ({
  idCuenta,
  codigo,
  nombre,
  tipo: 'ACTIVO',
  naturaleza: 'DEUDORA',
  usaAuxiliarProducto: false,
  idCuentaPadre: null,
  esAgrupadora: false,
  ...extra,
});

const PLAN: CuentaDelPlan[] = [
  cuenta(1, '1.1.1.01', 'Caja'),
  cuenta(2, '1.1.4.01', 'Inventario de mercaderías', {
    usaAuxiliarProducto: true,
  }),
  cuenta(3, '4.1.1.01', 'Ventas de mercaderías', {
    tipo: 'INGRESO',
    naturaleza: 'ACREEDORA',
    usaAuxiliarProducto: true,
  }),
  cuenta(10, '5.2.1', 'Gastos de operación', {
    tipo: 'GASTO',
    esAgrupadora: true,
  }),
  cuenta(11, '5.2.1.01', 'Alquileres', {
    tipo: 'GASTO',
    idCuentaPadre: 10,
  }),
];

describe('PlanCuentasComponent', () => {
  let planCuentas: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(opts: { verMayor?: boolean; respuesta?: unknown } = {}) {
    const { verMayor = true } = opts;
    planCuentas = jasmine
      .createSpy('planCuentas')
      .and.returnValue(opts.respuesta ?? of(PLAN));
    aviso = jasmine.createSpyObj('AvisoService', ['errorApi']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        { provide: ContabilidadService, useValue: { planCuentas } },
        { provide: SessionService, useValue: { puedeVer: () => verMayor } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(PlanCuentasComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  const filas = (f: ComponentFixture<unknown>) =>
    Array.from(el(f).querySelectorAll('tr.mat-mdc-row'));
  interface Interno {
    buscar(t: string): void;
  }

  it('lista las cuentas en el orden que llegan, con tipo y naturaleza en español', async () => {
    const f = crear();
    await asentar(f);
    expect(filas(f).length).toBe(5);
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('1.1.4.01');
    expect(texto).toContain('Inventario de mercaderías');
    expect(texto).toContain('Ingreso');
    expect(texto).toContain('Acreedora');
    expect(texto).toContain('Deudora');
  });

  it('sangra por nivel: una subcuenta más que su agrupadora', async () => {
    const f = crear();
    await asentar(f);
    const sangria = (fila: Element) =>
      (fila.querySelectorAll('td')[1] as HTMLElement).style.paddingLeft;
    expect(sangria(filas(f)[3])).toBe('16px'); // 5.2.1: nivel 0
    expect(sangria(filas(f)[4])).toBe('36px'); // 5.2.1.01: nivel 1
  });

  it('marca con ícono y texto las cuentas con auxiliar y las agrupadoras', async () => {
    const f = crear();
    await asentar(f);
    const aux = Array.from(el(f).querySelectorAll('.plan-marca')).filter((m) =>
      m.textContent?.includes('Auxiliar'),
    );
    const agr = Array.from(el(f).querySelectorAll('.plan-marca')).filter((m) =>
      m.textContent?.includes('Agrupadora'),
    );
    expect(aux.length).toBe(2);
    expect(agr.length).toBe(1);
    for (const m of [...aux, ...agr]) {
      expect(m.querySelector('mat-icon')).not.toBeNull();
    }
  });

  it('el buscador filtra por código o nombre sin distinguir tildes', async () => {
    const f = crear();
    await asentar(f);
    (f.componentInstance as unknown as Interno).buscar('MERCADERIAS');
    f.detectChanges();
    expect(filas(f).length).toBe(2);
    (f.componentInstance as unknown as Interno).buscar('5.2.1.');
    f.detectChanges();
    expect(filas(f).length).toBe(1);
    (f.componentInstance as unknown as Interno).buscar('zzz');
    f.detectChanges();
    expect(el(f).querySelector('.plan-vacio')).not.toBeNull();
    expect(el(f).textContent).toContain('Ninguna cuenta coincide');
  });

  it('«Ver mayor» enlaza a la cuenta, no está en la agrupadora y solo existe con libro_mayor.ver', async () => {
    const f = crear();
    await asentar(f);
    const enlaces = Array.from(
      el(f).querySelectorAll('a[aria-label^="Ver el mayor de"]'),
    );
    expect(enlaces.length).toBe(4);
    expect(enlaces[1].getAttribute('href')).toBe(
      '/contabilidad/mayor?idCuenta=2',
    );
    TestBed.resetTestingModule();
    const sin = crear({ verMayor: false });
    await asentar(sin);
    expect(
      el(sin).querySelectorAll('a[aria-label^="Ver el mayor de"]').length,
    ).toBe(0);
    expect(el(sin).textContent).not.toContain('Ver mayor');
  });

  it('un error al cargar se avisa', async () => {
    const f = crear({
      respuesta: throwError(() => new Error('x')),
    });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
  });
});

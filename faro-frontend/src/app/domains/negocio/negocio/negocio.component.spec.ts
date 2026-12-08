import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { CierreService } from '../../cierre/services/cierre.service';
import { Negocio } from '../models/negocio.model';
import { NegocioService } from '../services/negocio.service';
import { RegimenService } from '../services/regimen.service';
import { NegocioComponent } from './negocio.component';

const NEGOCIO: Negocio = {
  idNegocio: 1,
  nombre: 'Tienda Ana',
  nit: null,
  metodoValuacion: 'PPP',
  criterioProrrateo: 'PORCENTAJE_VENTAS',
  fechaInicio: '2026-11-01',
  regimenVigente: {
    codigo: 'GENERAL',
    nombre: 'General',
    factura: true,
    tasaIva: '0.1300',
    tasaIt: '0.0300',
    fechaDesde: '2026-11-01',
  },
};

describe('NegocioComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));
  let obtener: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  async function crear() {
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        {
          provide: NegocioService,
          useValue: {
            obtener,
            historialRegimenes: () => of([NEGOCIO.regimenVigente]),
          },
        },
        { provide: RegimenService, useValue: { catalogo: () => of([]) } },
        { provide: CierreService, useValue: { listar: () => of([]) } },
        {
          provide: SessionService,
          useValue: { puedeEditar: () => true, puedeVer: () => true },
        },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(NegocioComponent);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }

  it('carga el negocio y muestra las tres secciones', async () => {
    obtener = jasmine.createSpy('obtener').and.returnValue(of(NEGOCIO));
    const f = await crear();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('app-datos-negocio')).not.toBeNull();
    expect(el.querySelector('app-regimen-negocio')).not.toBeNull();
    expect(el.querySelector('app-prorrateo-negocio')).not.toBeNull();
    expect(f.componentInstance.haySinEnviar()).toBeFalse();
  });

  it('con cambios sin guardar en los datos, pide confirmar al salir', async () => {
    obtener = jasmine.createSpy('obtener').and.returnValue(of(NEGOCIO));
    const f = await crear();
    const campo = (f.nativeElement as HTMLElement).querySelector(
      'input',
    ) as HTMLInputElement;
    campo.value = 'Otro nombre';
    campo.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(f.componentInstance.haySinEnviar()).toBeTrue();
  });

  it('si no carga, lo avisa y ofrece reintentar', async () => {
    obtener = jasmine
      .createSpy('obtener')
      .and.returnValue(
        throwError(() => new HttpErrorResponse({ status: 500 })),
      );
    const f = await crear();
    expect(aviso.errorApi).toHaveBeenCalled();
    expect((f.nativeElement as HTMLElement).textContent).toContain(
      'Reintentar',
    );
  });
});

import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { CierreService } from '../../cierre/services/cierre.service';
import { MesDelCierre } from '../../cierre/models/cierre.model';
import { Negocio, RegimenVigente } from '../models/negocio.model';
import { RegimenTributario } from '../models/regimen.model';
import { NegocioService } from '../services/negocio.service';
import { RegimenService } from '../services/regimen.service';
import { RegimenNegocioComponent } from './regimen-negocio.component';

const GENERAL: RegimenVigente = {
  codigo: 'GENERAL',
  nombre: 'General',
  factura: true,
  tasaIva: '0.1300',
  tasaIt: '0.0300',
  fechaDesde: '2026-09-01',
};
const CATALOGO: RegimenTributario[] = [
  GENERAL,
  {
    codigo: 'SIMPLIFICADO',
    nombre: 'Simplificado',
    factura: false,
    tasaIva: '0.0000',
    tasaIt: '0.0000',
  },
];
const NEGOCIO = {
  idNegocio: 1,
  regimenVigente: GENERAL,
} as Negocio;

function mes(m: string, estado: MesDelCierre['estado']): MesDelCierre {
  return {
    mes: m,
    estado,
    fechaCierre: null,
    usuarioCierre: null,
    fechaReapertura: null,
    usuarioReapertura: null,
    motivoReapertura: null,
    cerrable: false,
    reabrible: false,
  };
}

describe('RegimenNegocioComponent', () => {
  let listarCierre: jasmine.Spy;
  let abrir: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;
  const ahora = new Date();
  // Fija «hoy» para que los meses ofrecidos no dependan del día de la prueba.
  beforeEach(() => jasmine.clock().install());
  afterEach(() => jasmine.clock().uninstall());

  async function crear(
    opts: {
      editar?: boolean;
      verCierre?: boolean;
      cierre?: MesDelCierre[];
      historial?: RegimenVigente[];
      cierreFalla?: boolean;
    } = {},
  ) {
    jasmine.clock().mockDate(new Date('2026-12-15T16:00:00Z'));
    const {
      editar = true,
      verCierre = true,
      cierre = [],
      historial = [GENERAL],
      cierreFalla = false,
    } = opts;
    listarCierre = jasmine
      .createSpy('listar')
      .and.returnValue(
        cierreFalla
          ? throwError(() => new HttpErrorResponse({ status: 500 }))
          : of(cierre),
      );
    abrir = jasmine
      .createSpy('open')
      .and.callFake(() => ({ afterClosed: () => of(undefined) }));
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
          useValue: { historialRegimenes: () => of(historial) },
        },
        { provide: RegimenService, useValue: { catalogo: () => of(CATALOGO) } },
        { provide: CierreService, useValue: { listar: listarCierre } },
        {
          provide: SessionService,
          useValue: {
            puedeEditar: () => editar,
            puedeVer: (m: string) =>
              m === 'cierre_mensual' ? verCierre : true,
          },
        },
        { provide: MatDialog, useValue: { open: abrir } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(RegimenNegocioComponent);
    f.componentRef.setInput('negocio', NEGOCIO);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const cambiar = (f: ComponentFixture<unknown>) =>
    Array.from(el(f).querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Cambiar régimen'),
    ) as HTMLButtonElement | undefined;
  void ahora;

  it('muestra el vigente con sus tasas leídas del backend y el historial con su desde', async () => {
    const f = await crear({
      historial: [
        { ...CATALOGO[1], fechaDesde: '2026-11-01' } as RegimenVigente,
        GENERAL,
      ],
    });
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('IVA 13,00 % e IT 3,00 %');
    expect(texto).toContain('Septiembre de 2026');
    expect(texto).toContain('Noviembre de 2026');
    expect(el(f).querySelectorAll('ol li').length).toBe(2);
    expect(texto).toContain('Vigente hoy');
  });

  it('sin permiso para ver el cierre no lo pide y ofrece hasta el mes actual', async () => {
    const f = await crear({ verCierre: false });
    expect(listarCierre).not.toHaveBeenCalled();
    (cambiar(f) as HTMLButtonElement).click();
    const data = abrir.calls.mostRecent().args[1].data;
    expect(data.meses.map((m: { valor: string }) => m.valor)).toEqual([
      '2026-12-01',
      '2026-11-01',
      '2026-10-01',
    ]);
    expect(data.regimenes.map((r: RegimenTributario) => r.codigo)).toEqual([
      'SIMPLIFICADO',
    ]);
  });

  it('con el cierre legible excluye los meses cerrados', async () => {
    const f = await crear({
      cierre: [
        mes('2026-09', 'CERRADO'),
        mes('2026-10', 'CERRADO'),
        mes('2026-11', 'ABIERTO'),
      ],
    });
    (cambiar(f) as HTMLButtonElement).click();
    const data = abrir.calls.mostRecent().args[1].data;
    expect(data.meses.map((m: { valor: string }) => m.valor)).toEqual([
      '2026-12-01',
      '2026-11-01',
    ]);
  });

  it('si el cierre falla, el backend decide: se ofrecen los meses hasta el actual', async () => {
    const f = await crear({ cierreFalla: true });
    (cambiar(f) as HTMLButtonElement).click();
    expect(abrir.calls.mostRecent().args[1].data.meses.length).toBe(3);
  });

  it('sin meses disponibles el botón queda deshabilitado y se explica por qué', async () => {
    const f = await crear({
      historial: [{ ...GENERAL, fechaDesde: '2026-12-01' }],
    });
    expect((cambiar(f) as HTMLButtonElement).disabled).toBeTrue();
    expect(el(f).textContent).toContain('No hay un mes disponible');
  });

  it('sin permiso para editar no hay botón', async () => {
    const f = await crear({ editar: false });
    expect(cambiar(f)).toBeUndefined();
  });
});

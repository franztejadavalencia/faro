import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import localeEs from '@angular/common/locales/es';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { Gasto } from '../models/gasto.model';
import { GastoService } from '../services/gasto.service';
import { GastoDetalleComponent } from './gasto-detalle.component';

const GASTO: Gasto = {
  idGasto: 9,
  numero: 3,
  fecha: '2026-12-02',
  categoria: { idCategoriaGasto: 4, nombre: 'Servicios básicos' },
  descripcion: 'Luz de diciembre',
  regimen: { idRegimen: 1, codigo: 'GENERAL', nombre: 'General' },
  conFactura: true,
  numeroFactura: '1234',
  medioPago: 'BANCO',
  bruto: '350.00',
  iva: '45.50',
  neto: '304.50',
  esRecurrente: true,
  idGastoOrigen: null,
  anulado: false,
  motivoAnulacion: null,
  usuarioAnulacion: null,
};
const ANULADO: Gasto = {
  ...GASTO,
  anulado: true,
  motivoAnulacion: 'Cargado dos veces',
  usuarioAnulacion: { idUsuario: 1, nombre: 'Rosa Quispe' },
};

describe('GastoDetalleComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let obtener: jasmine.Spy;
  let anular: jasmine.Spy;
  let abrir: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  function crear(
    opts: {
      gasto?: unknown;
      puedeAnular?: boolean;
      motivo?: string | null;
    } = {},
  ) {
    const { puedeAnular = true, motivo = 'Cargado dos veces' } = opts;
    obtener = jasmine
      .createSpy('obtener')
      .and.returnValue(opts.gasto ?? of(GASTO));
    anular = jasmine.createSpy('anular').and.returnValue(of(ANULADO));
    abrir = jasmine
      .createSpy('open')
      .and.callFake(() => ({ afterClosed: () => of(motivo) }));
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    params = new BehaviorSubject(convertToParamMap({ id: '9' }));
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params } },
        { provide: GastoService, useValue: { obtener, anular } },
        {
          provide: SessionService,
          useValue: { puedeAnular: () => puedeAnular },
        },
        { provide: MatDialog, useValue: { open: abrir } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(GastoDetalleComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  const botonAnular = (f: ComponentFixture<unknown>) =>
    Array.from(el(f).querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Anular'),
    );
  interface Interno {
    anular(): Promise<void>;
  }

  it('muestra la cabecera y el desglose: monto pagado, IVA y neto', async () => {
    const f = crear();
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(obtener).toHaveBeenCalledWith(9);
    expect(texto).toContain('Gasto 3');
    expect(texto).toContain('02/12/2026');
    expect(texto).toContain('Servicios básicos');
    expect(texto).toContain('Luz de diciembre');
    expect(texto).toContain('Con factura N.º 1234');
    expect(texto).toContain('General');
    expect(texto).toContain('Banco');
    expect(texto).toContain('Vigente');
    expect(el(f).querySelector('.detalle-recurrente mat-icon')).not.toBeNull();
    const totales = el(f).querySelector('.detalle-totales')?.textContent ?? '';
    expect(totales).toContain('Bs 350,00');
    expect(totales).toContain('Bs 45,50');
    expect(totales).toContain('Bs 304,50');
  });

  it('una copia enlaza al gasto del que salió; uno que no es copia no', async () => {
    const f = crear({ gasto: of({ ...GASTO, idGastoOrigen: 2 }) });
    await asentar(f);
    const enlace = Array.from(el(f).querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Gasto 2'),
    );
    expect(enlace?.getAttribute('href')).toBe('/gastos/2');
    TestBed.resetTestingModule();
    const sin = crear();
    await asentar(sin);
    expect(el(sin).textContent).not.toContain('Copiado de');
  });

  it('al abrir el gasto de origen, el mismo componente recarga con el nuevo id', async () => {
    const f = crear();
    await asentar(f);
    params.next(convertToParamMap({ id: '2' }));
    await asentar(f);
    expect(obtener).toHaveBeenCalledWith(2);
  });

  it('anula con el motivo pedido y muestra el gasto anulado', async () => {
    const f = crear();
    await asentar(f);
    await (f.componentInstance as unknown as Interno).anular();
    f.detectChanges();
    expect(abrir.calls.mostRecent().args[1].data.maxLength).toBe(500);
    expect(anular).toHaveBeenCalledWith(9, 'Cargado dos veces');
    expect(aviso.exito).toHaveBeenCalledWith('Gasto anulado.');
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('Anulado');
    expect(texto).toContain('Cargado dos veces');
    expect(texto).toContain('Rosa Quispe');
    expect(botonAnular(f)).toBeUndefined();
  });

  it('si se cierra el diálogo sin motivo no anula', async () => {
    const f = crear({ motivo: null });
    await asentar(f);
    await (f.componentInstance as unknown as Interno).anular();
    expect(anular).not.toHaveBeenCalled();
  });

  it('el 400 de la anulación sale con el texto del backend y el gasto sigue vigente', async () => {
    const f = crear();
    await asentar(f);
    const error = new HttpErrorResponse({
      status: 400,
      error: { message: 'El mes del gasto está cerrado.' },
    });
    anular.and.returnValue(throwError(() => error));
    await (f.componentInstance as unknown as Interno).anular();
    f.detectChanges();
    expect(aviso.errorApi).toHaveBeenCalledWith(
      error,
      'No se pudo anular el gasto',
    );
    expect(aviso.exito).not.toHaveBeenCalled();
    expect(el(f).textContent).toContain('Vigente');
  });

  it('un gasto ya anulado no ofrece anular y marca el estado con ícono y texto', async () => {
    const f = crear({ gasto: of(ANULADO) });
    await asentar(f);
    expect(botonAnular(f)).toBeUndefined();
    expect(el(f).querySelector('.detalle-anulado mat-icon')).not.toBeNull();
  });

  it('sin permiso de anular no muestra el botón', async () => {
    const f = crear({ puedeAnular: false });
    await asentar(f);
    expect(botonAnular(f)).toBeUndefined();
  });

  it('un gasto inexistente (404) se explica y se avisa', async () => {
    const f = crear({
      gasto: throwError(() => new HttpErrorResponse({ status: 404 })),
    });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(el(f).textContent).toContain('No se encontró el gasto');
  });
});

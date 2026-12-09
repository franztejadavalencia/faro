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
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { Venta } from '../models/venta.model';
import { VentaService } from '../services/venta.service';
import { VentaDetalleComponent } from './venta-detalle.component';

const VENTA: Venta = {
  idVenta: 9,
  numero: 3,
  fecha: '2026-12-09',
  tipo: 'POS',
  vendedor: { idUsuario: 2, nombre: 'Rosa Quispe' },
  regimen: { idRegimen: 1, codigo: 'GENERAL', nombre: 'General' },
  medioPago: 'EFECTIVO',
  cantidadLineas: 2,
  totalBruto: '40.00',
  totalDescuento: '0.00',
  totalIva: '5.20',
  totalIt: '1.20',
  totalNeto: '33.60',
  totalCosto: '20.00',
  anulado: false,
  motivoAnulacion: null,
  usuarioAnulacion: null,
  // 15:45 UTC = 11:45 en La Paz.
  fechaRegistro: '2026-12-09T15:45:00.000Z',
  lineas: [
    {
      idVentaDetalle: 1,
      idProducto: 7,
      codigo: 'L1',
      nombre: 'Leche',
      unidad: 'LITRO',
      cantidad: '2.000',
      precioUnitario: '5.0000',
      bruto: '10.00',
      descuento: '0.00',
      iva: '1.30',
      it: '0.30',
      neto: '8.40',
      costo: '5.00',
    },
    {
      idVentaDetalle: 2,
      idProducto: 8,
      codigo: 'P1',
      nombre: 'Pan',
      unidad: 'UNIDAD',
      cantidad: '10.000',
      precioUnitario: '3.0000',
      bruto: '30.00',
      descuento: '0.00',
      iva: '3.90',
      it: '0.90',
      neto: '25.20',
      costo: '15.00',
    },
  ],
};
const ANULADA: Venta = {
  ...VENTA,
  anulado: true,
  motivoAnulacion: 'Cobro duplicado',
  usuarioAnulacion: { idUsuario: 1, nombre: 'Ana Dueña' },
};

function sinCostos(v: Venta): Venta {
  const resto = { ...v };
  delete resto.totalCosto;
  return {
    ...resto,
    lineas: v.lineas.map((l) => {
      const r = { ...l };
      delete r.costo;
      return r;
    }),
  };
}

describe('VentaDetalleComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let obtener: jasmine.Spy;
  let anular: jasmine.Spy;
  let abrir: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    opts: {
      venta?: unknown;
      puedeAnular?: boolean;
      verPos?: boolean;
      motivo?: string | null;
    } = {},
  ) {
    const {
      puedeAnular = true,
      verPos = true,
      motivo = 'Cobro duplicado',
    } = opts;
    obtener = jasmine
      .createSpy('obtener')
      .and.returnValue(opts.venta ?? of(VENTA));
    anular = jasmine.createSpy('anular').and.returnValue(of(ANULADA));
    abrir = jasmine
      .createSpy('open')
      .and.callFake(() => ({ afterClosed: () => of(motivo) }));
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '9' }) } },
        },
        { provide: VentaService, useValue: { obtener, anular } },
        {
          provide: SessionService,
          useValue: { puedeAnular: () => puedeAnular, puedeVer: () => verPos },
        },
        { provide: MatDialog, useValue: { open: abrir } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(VentaDetalleComponent);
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

  it('muestra la cabecera, las líneas por su unidad, el desglose, el costo y los totales', async () => {
    const f = crear();
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(obtener).toHaveBeenCalledWith(9);
    expect(texto).toContain('Venta 3');
    expect(texto).toContain('09/12/2026 11:45');
    expect(texto).toContain('Punto de venta');
    expect(texto).toContain('Rosa Quispe');
    expect(texto).toContain('General');
    expect(texto).toContain('Efectivo');
    expect(texto).toContain('Vigente');
    const cantidades = Array.from(el(f).querySelectorAll('tr.mat-mdc-row')).map(
      (fila) => fila.querySelectorAll('td')[2].textContent?.trim(),
    );
    expect(cantidades).toEqual(['2,000', '10']);
    expect(texto).toContain('Bs 5,0000');
    expect(texto).toContain('Bs 10,00');
    expect(texto).toContain('Bs 1,30');
    expect(texto).toContain('Bs 0,30');
    expect(texto).toContain('Bs 8,40');
    expect(texto).toContain('Costo');
    expect(texto).toContain('Bs 5,00');
    const totales = el(f).querySelector('.detalle-totales')?.textContent ?? '';
    expect(totales).toContain('Bs 40,00');
    expect(totales).toContain('Bs 5,20');
    expect(totales).toContain('Bs 33,60');
    expect(totales).toContain('Bs 20,00');
  });

  it('sin ver_costos no pinta el costo, pero sí el IVA, el IT y la venta neta', async () => {
    const f = crear({ venta: of(sinCostos(VENTA)) });
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(texto).not.toContain('Costo');
    expect(texto).not.toContain('Bs 20,00');
    expect(texto).toContain('Bs 5,20');
    expect(texto).toContain('Bs 1,20');
    expect(texto).toContain('Bs 33,60');
  });

  it('una venta del POS enlaza a su comprobante solo con pos.ver; una resumida, nunca', async () => {
    const con = crear();
    await asentar(con);
    const enlace = Array.from(el(con).querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Ver comprobante'),
    );
    expect(enlace?.getAttribute('href')).toBe('/pos/comprobante/9');
    TestBed.resetTestingModule();
    const sin = crear({ verPos: false });
    await asentar(sin);
    expect(el(sin).textContent).not.toContain('Ver comprobante');
    TestBed.resetTestingModule();
    const resumida = crear({ venta: of({ ...VENTA, tipo: 'RESUMEN' }) });
    await asentar(resumida);
    expect(el(resumida).textContent).not.toContain('Ver comprobante');
    expect(el(resumida).textContent).toContain('Resumida');
  });

  it('anula con el motivo pedido y muestra la venta anulada', async () => {
    const f = crear();
    await asentar(f);
    await (f.componentInstance as unknown as Interno).anular();
    f.detectChanges();
    expect(abrir.calls.mostRecent().args[1].data.maxLength).toBe(500);
    expect(anular).toHaveBeenCalledWith(9, 'Cobro duplicado');
    expect(aviso.exito).toHaveBeenCalledWith('Venta anulada.');
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('Anulada');
    expect(texto).toContain('Cobro duplicado');
    expect(texto).toContain('Ana Dueña');
    expect(botonAnular(f)).toBeUndefined();
  });

  it('si se cierra el diálogo sin motivo no anula', async () => {
    const f = crear({ motivo: null });
    await asentar(f);
    await (f.componentInstance as unknown as Interno).anular();
    expect(anular).not.toHaveBeenCalled();
  });

  it('el 400 de la anulación sale con el texto del backend y la venta sigue vigente', async () => {
    const f = crear();
    await asentar(f);
    const error = new HttpErrorResponse({
      status: 400,
      error: { message: 'El mes de la venta está cerrado.' },
    });
    anular.and.returnValue(throwError(() => error));
    await (f.componentInstance as unknown as Interno).anular();
    f.detectChanges();
    expect(aviso.errorApi).toHaveBeenCalledWith(
      error,
      'No se pudo anular la venta',
    );
    expect(aviso.exito).not.toHaveBeenCalled();
    expect(el(f).textContent).toContain('Vigente');
  });

  it('una venta ya anulada no ofrece anular y marca el estado con ícono y texto', async () => {
    const f = crear({ venta: of(ANULADA) });
    await asentar(f);
    expect(botonAnular(f)).toBeUndefined();
    expect(el(f).querySelector('.detalle-anulada mat-icon')).not.toBeNull();
  });

  it('sin permiso de anular no muestra el botón', async () => {
    const f = crear({ puedeAnular: false });
    await asentar(f);
    expect(botonAnular(f)).toBeUndefined();
  });

  it('una venta inexistente (404) se explica y se avisa', async () => {
    const f = crear({
      venta: throwError(() => new HttpErrorResponse({ status: 404 })),
    });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(el(f).textContent).toContain('No se encontró la venta');
  });
});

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
import { Compra } from '../models/compra.model';
import { CompraService } from '../services/compra.service';
import { CompraDetalleComponent } from './compra-detalle.component';

const COMPRA: Compra = {
  idCompra: 9,
  numero: 3,
  fecha: '2026-12-02',
  proveedor: { idProveedor: 4, nombre: 'Distribuidora Andina' },
  regimen: { idRegimen: 1, codigo: 'GENERAL', nombre: 'General' },
  conFactura: true,
  numeroFactura: '1234',
  medioPago: 'BANCO',
  cantidadLineas: 2,
  totalBruto: '115.00',
  totalDescuento: '0.00',
  totalIva: '14.95',
  totalNeto: '100.05',
  anulado: false,
  motivoAnulacion: null,
  usuarioAnulacion: null,
  observacion: 'Entrega del lunes',
  lineas: [
    {
      idCompraDetalle: 1,
      idProducto: 7,
      codigo: 'L1',
      nombre: 'Leche',
      unidad: 'LITRO',
      cantidad: '10.000',
      precioUnitario: '10.0000',
      bruto: '100.00',
      descuento: '0.00',
      iva: '13.00',
      neto: '87.00',
      costoUnitario: '8.7000',
    },
    {
      idCompraDetalle: 2,
      idProducto: 8,
      codigo: 'P1',
      nombre: 'Pan',
      unidad: 'UNIDAD',
      cantidad: '5.000',
      precioUnitario: '3.0000',
      bruto: '15.00',
      descuento: '0.00',
      iva: '1.95',
      neto: '13.05',
      costoUnitario: '2.6100',
    },
  ],
};
const ANULADA: Compra = {
  ...COMPRA,
  anulado: true,
  motivoAnulacion: 'Se cargó dos veces',
  usuarioAnulacion: { idUsuario: 1, nombre: 'Rosa Quispe' },
};

function sinMontos(c: Compra): Compra {
  const resto = { ...c };
  delete resto.totalBruto;
  delete resto.totalDescuento;
  delete resto.totalIva;
  delete resto.totalNeto;
  return {
    ...resto,
    lineas: c.lineas.map((l) => {
      const r = { ...l };
      delete r.precioUnitario;
      delete r.bruto;
      delete r.descuento;
      delete r.iva;
      delete r.neto;
      delete r.costoUnitario;
      return r;
    }),
  };
}

describe('CompraDetalleComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let obtener: jasmine.Spy;
  let anular: jasmine.Spy;
  let abrir: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    opts: {
      compra?: unknown;
      puedeAnular?: boolean;
      motivo?: string | null;
    } = {},
  ) {
    const { puedeAnular = true, motivo = 'Se cargó dos veces' } = opts;
    obtener = jasmine
      .createSpy('obtener')
      .and.returnValue(opts.compra ?? of(COMPRA));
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
        { provide: CompraService, useValue: { obtener, anular } },
        {
          provide: SessionService,
          useValue: { puedeAnular: () => puedeAnular },
        },
        { provide: MatDialog, useValue: { open: abrir } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(CompraDetalleComponent);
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

  it('muestra la cabecera, las líneas por su unidad y el desglose con los totales', async () => {
    const f = crear();
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(obtener).toHaveBeenCalledWith(9);
    expect(texto).toContain('Compra 3');
    expect(texto).toContain('02/12/2026');
    expect(texto).toContain('Distribuidora Andina');
    expect(texto).toContain('Con factura N.º 1234');
    expect(texto).toContain('General');
    expect(texto).toContain('Banco');
    expect(texto).toContain('Entrega del lunes');
    expect(texto).toContain('Vigente');
    // Por litro, 3 decimales; por unidad, entero.
    expect(texto).toContain('10,000');
    expect(texto).not.toContain('5,000');
    expect(texto).toContain('Bs 10,0000');
    expect(texto).toContain('Bs 100,00');
    expect(texto).toContain('Bs 13,00');
    expect(texto).toContain('Bs 8,7000');
    expect(texto).toContain('Total pagado');
    expect(texto).toContain('Bs 115,00');
    expect(texto).toContain('Bs 14,95');
    expect(texto).toContain('Bs 100,05');
  });

  it('sin proveedor ni factura lo dice', async () => {
    const f = crear({
      compra: of({
        ...COMPRA,
        proveedor: null,
        conFactura: false,
        numeroFactura: null,
        observacion: null,
      }),
    });
    await asentar(f);
    expect(el(f).textContent).toContain('Sin proveedor');
    expect(el(f).textContent).toContain('Sin factura');
  });

  it('sin ver_costos no pinta ningún monto', async () => {
    const f = crear({ compra: of(sinMontos(COMPRA)) });
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(texto).not.toContain('Bs');
    expect(texto).not.toContain('Precio unitario');
    expect(texto).not.toContain('Total pagado');
    expect(texto).toContain('10,000');
  });

  it('anula con el motivo pedido y muestra la compra anulada', async () => {
    const f = crear();
    await asentar(f);
    await (f.componentInstance as unknown as Interno).anular();
    f.detectChanges();
    expect(abrir.calls.mostRecent().args[1].data.maxLength).toBe(500);
    expect(anular).toHaveBeenCalledWith(9, 'Se cargó dos veces');
    expect(aviso.exito).toHaveBeenCalledWith('Compra anulada.');
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('Anulada');
    expect(texto).toContain('Se cargó dos veces');
    expect(texto).toContain('Rosa Quispe');
    expect(botonAnular(f)).toBeUndefined();
  });

  it('si se cierra el diálogo sin motivo no anula', async () => {
    const f = crear({ motivo: null });
    await asentar(f);
    await (f.componentInstance as unknown as Interno).anular();
    expect(anular).not.toHaveBeenCalled();
  });

  it('el 400 de la anulación sale con el texto del backend y la compra sigue vigente', async () => {
    const f = crear();
    await asentar(f);
    const error = new HttpErrorResponse({
      status: 400,
      error: { message: 'Hay salidas posteriores de «Leche».' },
    });
    anular.and.returnValue(throwError(() => error));
    await (f.componentInstance as unknown as Interno).anular();
    f.detectChanges();
    expect(aviso.errorApi).toHaveBeenCalledWith(
      error,
      'No se pudo anular la compra',
    );
    expect(aviso.exito).not.toHaveBeenCalled();
    expect(el(f).textContent).toContain('Vigente');
  });

  it('una compra ya anulada no ofrece anular y marca el estado con ícono y texto', async () => {
    const f = crear({ compra: of(ANULADA) });
    await asentar(f);
    expect(botonAnular(f)).toBeUndefined();
    expect(el(f).querySelector('.detalle-anulada mat-icon')).not.toBeNull();
  });

  it('sin permiso de anular no muestra el botón', async () => {
    const f = crear({ puedeAnular: false });
    await asentar(f);
    expect(botonAnular(f)).toBeUndefined();
  });

  it('una compra inexistente (404) se explica y se avisa', async () => {
    const f = crear({
      compra: throwError(() => new HttpErrorResponse({ status: 404 })),
    });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(el(f).textContent).toContain('No se encontró la compra');
  });
});

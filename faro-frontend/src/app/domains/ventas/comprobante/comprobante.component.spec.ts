import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import localeEs from '@angular/common/locales/es';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { Comprobante } from '../models/pos.model';
import { PosService } from '../services/pos.service';
import { ComprobanteComponent } from './comprobante.component';

const COMPROBANTE: Comprobante = {
  negocio: { nombre: 'Tienda Demo', nit: '1234567019' },
  idVenta: 31,
  numero: 8,
  fecha: '2026-12-09',
  // 15:45 UTC = 11:45 en La Paz.
  horaRegistro: '2026-12-09T15:45:00.000Z',
  cajero: { idUsuario: 2, nombre: 'Rosa Quispe' },
  medioPago: 'BANCO',
  lineas: [
    {
      idProducto: 1,
      codigo: 'R1',
      nombre: 'Refresco',
      unidad: 'LITRO',
      cantidad: '2.000',
      precioUnitario: '5.00',
      importe: '10.00',
    },
    {
      idProducto: 2,
      codigo: 'P1',
      nombre: 'Pan',
      unidad: 'UNIDAD',
      cantidad: '10.000',
      precioUnitario: '3.00',
      importe: '30.00',
    },
  ],
  total: '40.00',
  anulado: false,
};

describe('ComprobanteComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let comprobante: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(opts: { respuesta?: unknown; puedeVender?: boolean } = {}) {
    const { puedeVender = true } = opts;
    comprobante = jasmine
      .createSpy('comprobante')
      .and.returnValue(opts.respuesta ?? of(COMPROBANTE));
    aviso = jasmine.createSpyObj('AvisoService', ['errorApi']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '31' }) } },
        },
        { provide: PosService, useValue: { comprobante } },
        {
          provide: SessionService,
          useValue: { puedeCrear: () => puedeVender },
        },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(ComprobanteComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };

  it('muestra el negocio, el número, la fecha y hora de La Paz, el cajero, el pago, las líneas y el total', async () => {
    const f = crear();
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(comprobante).toHaveBeenCalledWith(31);
    expect(texto).toContain('Tienda Demo');
    expect(texto).toContain('NIT 1234567019');
    expect(texto).toContain('Comprobante N.º 8');
    expect(texto).toContain('09/12/2026 11:45');
    expect(texto).toContain('Rosa Quispe');
    expect(texto).toContain('QR (banco)');
    expect(texto).toContain('Refresco');
    // Por litro, 3 decimales; por unidad, entero.
    const cantidades = Array.from(
      el(f).querySelectorAll('.comprobante-lineas tbody tr'),
    ).map((fila) => fila.querySelectorAll('td')[1].textContent?.trim());
    expect(cantidades).toEqual(['2,000', '10']);
    expect(texto).toContain('Bs 5,00');
    expect(texto).toContain('Bs 10,00');
    expect(texto).toContain('Bs 30,00');
    expect(texto).toContain('Bs 40,00');
    expect(texto).toContain('Comprobante interno: no es una factura.');
    expect(texto).not.toContain('Anulado');
  });

  it('sin NIT no pinta la línea del NIT', async () => {
    const f = crear({
      respuesta: of({
        ...COMPROBANTE,
        negocio: { nombre: 'Tienda', nit: null },
      }),
    });
    await asentar(f);
    expect(el(f).textContent).not.toContain('NIT');
  });

  it('una venta anulada se marca con ícono y texto', async () => {
    const f = crear({ respuesta: of({ ...COMPROBANTE, anulado: true }) });
    await asentar(f);
    expect(el(f).querySelector('.comprobante-anulado')?.textContent).toContain(
      'Anulado',
    );
    expect(el(f).querySelector('.comprobante-anulado mat-icon')).not.toBeNull();
  });

  it('«Imprimir» abre el diálogo de impresión del navegador', async () => {
    const f = crear();
    await asentar(f);
    const imprimir = spyOn(window, 'print');
    const boton = Array.from(el(f).querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Imprimir'),
    );
    boton?.click();
    expect(imprimir).toHaveBeenCalledTimes(1);
  });

  it('los botones no se imprimen y «Nueva venta» enlaza al POS', async () => {
    const f = crear();
    await asentar(f);
    expect(el(f).querySelector('.comprobante-acciones')?.classList).toContain(
      'no-imprimir',
    );
    const nueva = Array.from(el(f).querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Nueva venta'),
    );
    expect(nueva?.getAttribute('href')).toBe('/pos');
  });

  it('sin pos.crear no ofrece «Nueva venta»', async () => {
    const f = crear({ puedeVender: false });
    await asentar(f);
    expect(el(f).textContent).not.toContain('Nueva venta');
  });

  it('una venta que no es del POS (404) se explica y se avisa', async () => {
    const f = crear({
      respuesta: throwError(() => new HttpErrorResponse({ status: 404 })),
    });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(el(f).textContent).toContain('No se encontró el comprobante');
    expect(el(f).querySelector('.comprobante')).toBeNull();
  });
});

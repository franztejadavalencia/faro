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

import { provideSinAnimaciones } from '../../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { Ajuste } from '../../models/ajuste.model';
import { AjusteInventarioService } from '../../services/ajuste-inventario.service';
import { AjusteDetalleComponent } from './ajuste-detalle.component';

const AJUSTE: Ajuste = {
  idAjusteInventario: 9,
  numero: 3,
  fecha: '2026-12-02',
  tipo: 'MERMA',
  motivo: 'Se cayó la caja',
  cantidadLineas: 2,
  totalValor: '15.00',
  anulado: false,
  motivoAnulacion: null,
  usuarioAnulacion: null,
  lineas: [
    {
      idAjusteInventarioDetalle: 1,
      idProducto: 7,
      codigo: 'L1',
      nombre: 'Leche',
      unidad: 'LITRO',
      signo: -1,
      cantidad: '2.000',
      costoUnitario: '5.0000',
      valor: '10.00',
    },
    {
      idAjusteInventarioDetalle: 2,
      idProducto: 8,
      codigo: 'P1',
      nombre: 'Pan',
      unidad: 'UNIDAD',
      signo: 1,
      cantidad: '5.000',
      costoUnitario: '1.0000',
      valor: '5.00',
    },
  ],
};
const ANULADO: Ajuste = {
  ...AJUSTE,
  anulado: true,
  motivoAnulacion: 'Error de conteo',
  usuarioAnulacion: { idUsuario: 1, nombre: 'Rosa Quispe' },
};

function sinCostos(a: Ajuste): Ajuste {
  const resto = { ...a };
  delete resto.totalValor;
  return {
    ...resto,
    lineas: a.lineas.map((l) => {
      const r = { ...l };
      delete r.costoUnitario;
      delete r.valor;
      return r;
    }),
  };
}

describe('AjusteDetalleComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let obtener: jasmine.Spy;
  let anular: jasmine.Spy;
  let abrir: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    opts: {
      ajuste?: unknown;
      puedeAnular?: boolean;
      motivo?: string | null;
    } = {},
  ) {
    const { puedeAnular = true, motivo = 'Error de conteo' } = opts;
    obtener = jasmine
      .createSpy('obtener')
      .and.returnValue(opts.ajuste ?? of(AJUSTE));
    anular = jasmine.createSpy('anular').and.returnValue(of(ANULADO));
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
        { provide: AjusteInventarioService, useValue: { obtener, anular } },
        {
          provide: SessionService,
          useValue: { puedeAnular: () => puedeAnular },
        },
        { provide: MatDialog, useValue: { open: abrir } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(AjusteDetalleComponent);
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

  it('muestra la cabecera y las líneas con su signo, costo y valor', async () => {
    const f = crear();
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(obtener).toHaveBeenCalledWith(9);
    expect(texto).toContain('Ajuste 3');
    expect(texto).toContain('02/12/2026');
    expect(texto).toContain('Merma');
    expect(texto).toContain('Se cayó la caja');
    expect(texto).toContain('Vigente');
    expect(texto).toContain('Salida');
    expect(texto).toContain('Entrada');
    // Por litro, 3 decimales; por unidad, entero.
    expect(texto).toContain('2,000');
    const cantidades = Array.from(el(f).querySelectorAll('tr.mat-mdc-row')).map(
      (fila) => fila.querySelectorAll('td')[3].textContent?.trim(),
    );
    expect(cantidades).toEqual(['2,000', '5']);
    expect(texto).toContain('Bs 5,0000');
    expect(texto).toContain('Bs 10,00');
    expect(texto).toContain('Bs 15,00');
  });

  it('sin ver_costos no pinta costos, valores ni total', async () => {
    const f = crear({ ajuste: of(sinCostos(AJUSTE)) });
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(texto).not.toContain('Costo unitario');
    expect(texto).not.toContain('Valor');
    expect(texto).not.toContain('Bs');
    expect(texto).toContain('2,000');
  });

  it('anula con el motivo pedido y muestra el ajuste anulado', async () => {
    const f = crear();
    await asentar(f);
    await (f.componentInstance as unknown as Interno).anular();
    f.detectChanges();
    expect(abrir.calls.mostRecent().args[1].data.maxLength).toBe(500);
    expect(anular).toHaveBeenCalledWith(9, 'Error de conteo');
    expect(aviso.exito).toHaveBeenCalledWith('Ajuste anulado.');
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('Anulado');
    expect(texto).toContain('Error de conteo');
    expect(texto).toContain('Rosa Quispe');
    expect(botonAnular(f)).toBeUndefined();
  });

  it('si se cierra el diálogo sin motivo no anula', async () => {
    const f = crear({ motivo: null });
    await asentar(f);
    await (f.componentInstance as unknown as Interno).anular();
    expect(anular).not.toHaveBeenCalled();
  });

  it('el 400 de la anulación se muestra con el texto del backend y el ajuste sigue vigente', async () => {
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
      'No se pudo anular el ajuste',
    );
    expect(aviso.exito).not.toHaveBeenCalled();
    expect(el(f).textContent).toContain('Vigente');
  });

  it('un ajuste ya anulado no ofrece anular', async () => {
    const f = crear({ ajuste: of(ANULADO) });
    await asentar(f);
    expect(botonAnular(f)).toBeUndefined();
    expect(el(f).querySelector('.detalle-anulado mat-icon')).not.toBeNull();
  });

  it('sin permiso de anular no muestra el botón', async () => {
    const f = crear({ puedeAnular: false });
    await asentar(f);
    expect(botonAnular(f)).toBeUndefined();
  });

  it('un ajuste inexistente (404) se explica y se avisa', async () => {
    const f = crear({
      ajuste: throwError(() => new HttpErrorResponse({ status: 404 })),
    });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
    expect(el(f).textContent).toContain('No se encontró el ajuste');
  });
});

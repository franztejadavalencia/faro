import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import localeEs from '@angular/common/locales/es';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { mesActualEnLaPaz } from '@shared/utils/mes.util';
import { NegocioService } from '../../negocio/services/negocio.service';
import { Cierre, MesDelCierre } from '../models/cierre.model';
import { CierreService } from '../services/cierre.service';
import { CerrarMesDialogComponent } from './cerrar-mes-dialog.component';
import { CierreComponent } from './cierre.component';

const hoy = mesActualEnLaPaz();
const MES_ACTUAL = `${hoy.anio}-${String(hoy.mes).padStart(2, '0')}`;

const mes = (
  m: string,
  estado: MesDelCierre['estado'],
  extra: Partial<MesDelCierre> = {},
): MesDelCierre => ({
  mes: m,
  estado,
  fechaCierre: null,
  usuarioCierre: null,
  fechaReapertura: null,
  usuarioReapertura: null,
  motivoReapertura: null,
  cerrable: false,
  reabrible: false,
  ...extra,
});

const MESES: MesDelCierre[] = [
  mes('2026-01', 'ABIERTO'),
  mes('2026-08', 'CERRADO', {
    fechaCierre: '2026-09-02T15:45:00.000Z',
    usuarioCierre: { idUsuario: 1, nombre: 'Ana Dueña' },
  }),
  mes('2026-09', 'CERRADO', {
    fechaCierre: '2026-10-02T15:45:00.000Z',
    usuarioCierre: { idUsuario: 1, nombre: 'Ana Dueña' },
    fechaReapertura: '2026-10-05T15:45:00.000Z',
    usuarioReapertura: { idUsuario: 1, nombre: 'Ana Dueña' },
    motivoReapertura: 'Faltaba una compra',
    reabrible: true,
  }),
  mes('2026-10', 'SIN_MOVIMIENTOS', { cerrable: true }),
  mes(MES_ACTUAL, 'ABIERTO'),
];

const RESUMEN: Cierre = {
  periodo: mes('2026-10', 'CERRADO'),
  resumen: {
    criterio: 'PORCENTAJE_VENTAS',
    gastoTotal: '3600.00',
    gastoSinAsignar: '0.00',
    cantidadProductos: 10,
    ventaNeta: '9000.00',
    margenContribucion: '4100.50',
    utilidadNeta: '-120.00',
  },
};

describe('CierreComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let listar: jasmine.Spy;
  let cerrar: jasmine.Spy;
  let reabrir: jasmine.Spy;
  let abrir: jasmine.Spy;
  let obtenerNegocio: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;
  let acepta: boolean;
  let motivo: string | null;

  function crear(
    opts: {
      permisos?: string[] | 'todos';
      sinCerrar?: boolean;
      sinReabrir?: boolean;
      cierre?: unknown;
      reapertura?: unknown;
      aceptaCierre?: boolean;
      motivoReapertura?: string | null;
    } = {},
  ) {
    const permisos = opts.permisos ?? 'todos';
    acepta = opts.aceptaCierre ?? true;
    motivo =
      opts.motivoReapertura === undefined
        ? 'Faltaba una compra'
        : opts.motivoReapertura;
    listar = jasmine.createSpy('listar').and.returnValue(of(MESES));
    cerrar = jasmine
      .createSpy('cerrar')
      .and.returnValue(opts.cierre ?? of(RESUMEN));
    reabrir = jasmine
      .createSpy('reabrir')
      .and.returnValue(
        opts.reapertura ??
          of({ periodo: mes('2026-09', 'ABIERTO'), resumen: null }),
      );
    abrir = jasmine.createSpy('open').and.callFake((componente: unknown) => ({
      afterClosed: () =>
        of(componente === MotivoDialogComponent ? motivo : acepta),
    }));
    obtenerNegocio = jasmine
      .createSpy('obtener')
      .and.returnValue(of({ criterioProrrateo: 'UNIDADES' }));
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        { provide: CierreService, useValue: { listar, cerrar, reabrir } },
        { provide: NegocioService, useValue: { obtener: obtenerNegocio } },
        {
          provide: SessionService,
          useValue: {
            puedeVer: (m: string) =>
              permisos === 'todos' || permisos.includes(m),
            tieneOpcionModuloSistema: (m: string, o: string) =>
              m === 'cierre_mensual' &&
              !(opts.sinCerrar && o === 'cerrar') &&
              !(opts.sinReabrir && o === 'reabrir'),
          },
        },
        { provide: MatDialog, useValue: { open: abrir } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(CierreComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  const boton = (f: ComponentFixture<unknown>, etiqueta: string) =>
    el(f).querySelector(
      `button[aria-label="${etiqueta}"]`,
    ) as HTMLButtonElement | null;
  const filas = (f: ComponentFixture<unknown>) =>
    Array.from(el(f).querySelectorAll('tr.mat-mdc-row'));
  const sinRespuesta = () =>
    throwError(
      () =>
        new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') }),
    );
  const error400 = (message: string) =>
    throwError(
      () => new HttpErrorResponse({ status: 400, error: { message } }),
    );
  interface Interno {
    cerrar(m: MesDelCierre): Promise<void>;
    reabrir(m: MesDelCierre): Promise<void>;
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;
  const octubre = MESES[3];
  const septiembre = MESES[2];

  describe('lista', () => {
    it('muestra los meses del más reciente al más antiguo', async () => {
      const f = crear();
      await asentar(f);
      const primeras = filas(f).map((fila) =>
        fila.querySelector('td')?.textContent?.trim(),
      );
      expect(primeras.length).toBe(5);
      expect(primeras[1]).toBe('Octubre de 2026');
      expect(primeras[2]).toBe('Septiembre de 2026');
      expect(primeras[4]).toBe('Enero de 2026');
    });

    it('cada estado lleva ícono y texto', async () => {
      const f = crear();
      await asentar(f);
      const estados = Array.from(el(f).querySelectorAll('.cierre-estado'));
      const textos = estados.map((e) => e.textContent ?? '');
      expect(textos.some((t) => t.includes('Abierto'))).toBeTrue();
      expect(textos.some((t) => t.includes('Cerrado'))).toBeTrue();
      expect(textos.some((t) => t.includes('Sin movimientos'))).toBeTrue();
      for (const e of estados)
        expect(e.querySelector('mat-icon')).not.toBeNull();
    });

    it('un mes cerrado dice cuándo y quién lo cerró; uno reabierto, cuándo, quién y por qué', async () => {
      const f = crear();
      await asentar(f);
      const texto = el(f).textContent ?? '';
      expect(texto).toContain('02/10/2026 11:45');
      expect(texto).toContain('por Ana Dueña');
      expect(texto).toContain('05/10/2026 11:45');
      expect(texto).toContain('«Faltaba una compra»');
    });

    it('explica las reglas en palabras simples', async () => {
      const f = crear();
      await asentar(f);
      const ayuda = el(f).querySelector('.cierre-ayuda')?.textContent ?? '';
      expect(ayuda).toContain('en orden');
      expect(ayuda).toContain('no admite registros ni anulaciones');
      expect(ayuda).toContain('último');
    });

    it('«Cerrar» solo en el mes cerrable y «Reabrir» solo en el reabrible', async () => {
      const f = crear();
      await asentar(f);
      expect(boton(f, 'Cerrar Octubre de 2026')).not.toBeNull();
      expect(boton(f, 'Reabrir Septiembre de 2026')).not.toBeNull();
      expect(
        el(f).querySelectorAll('button[aria-label^="Cerrar"]').length,
      ).toBe(1);
      expect(
        el(f).querySelectorAll('button[aria-label^="Reabrir"]').length,
      ).toBe(1);
    });

    it('el mes en curso nunca se cierra y dice por qué; uno viejo explica que antes hay que cerrar los anteriores', async () => {
      const f = crear();
      await asentar(f);
      const texto = el(f).textContent ?? '';
      expect(texto).toContain('Todavía no terminó');
      expect(texto).toContain('Antes hay que cerrar los meses anteriores');
    });

    it('sin cierre_mensual.cerrar no hay «Cerrar»; sin cierre_mensual.reabrir no hay «Reabrir»', async () => {
      const sinCerrar = crear({ sinCerrar: true });
      await asentar(sinCerrar);
      expect(
        el(sinCerrar).querySelectorAll('button[aria-label^="Cerrar"]').length,
      ).toBe(0);
      expect(
        el(sinCerrar).querySelectorAll('button[aria-label^="Reabrir"]').length,
      ).toBe(1);
      TestBed.resetTestingModule();
      const sinReabrir = crear({ sinReabrir: true });
      await asentar(sinReabrir);
      expect(
        el(sinReabrir).querySelectorAll('button[aria-label^="Cerrar"]').length,
      ).toBe(1);
      expect(
        el(sinReabrir).querySelectorAll('button[aria-label^="Reabrir"]').length,
      ).toBe(0);
    });

    it('un error al cargar se avisa', async () => {
      const f = crear();
      listar.and.returnValue(throwError(() => new Error('x')));
      await interno(f).cerrar(octubre);
      expect(aviso.errorApi).toHaveBeenCalled();
    });
  });

  describe('cerrar', () => {
    it('abre la confirmación con el mes, el criterio vigente y el enlace al cuadre', async () => {
      const f = crear();
      await asentar(f);
      await interno(f).cerrar(octubre);
      const [componente, config] = abrir.calls.mostRecent().args;
      expect(componente).toBe(CerrarMesDialogComponent);
      expect(config.data).toEqual({
        mes: '2026-10',
        etiqueta: 'Octubre de 2026',
        criterio: 'Según las unidades vendidas',
        puedeVerCuadre: true,
      });
    });

    it('sin negocio.ver no pide el criterio; sin cuadre.ver no ofrece el cuadre', async () => {
      const f = crear({ permisos: ['cierre_mensual'] });
      await asentar(f);
      await interno(f).cerrar(octubre);
      expect(obtenerNegocio).not.toHaveBeenCalled();
      expect(abrir.calls.mostRecent().args[1].data).toEqual({
        mes: '2026-10',
        etiqueta: 'Octubre de 2026',
        criterio: null,
        puedeVerCuadre: false,
      });
      expect(aviso.errorApi).not.toHaveBeenCalled();
    });

    it('si se cancela la confirmación no cierra nada', async () => {
      const f = crear({ aceptaCierre: false });
      await asentar(f);
      await interno(f).cerrar(octubre);
      expect(cerrar).not.toHaveBeenCalled();
    });

    it('al aceptar cierra el mes pedido, muestra el resumen con signo y color y vuelve a pedir la lista', async () => {
      const f = crear();
      await asentar(f);
      const antes = listar.calls.count();
      await interno(f).cerrar(octubre);
      f.detectChanges();
      expect(cerrar).toHaveBeenCalledWith('2026-10');
      expect(aviso.exito).toHaveBeenCalledWith(
        'Octubre de 2026 quedó cerrado.',
      );
      expect(listar.calls.count()).toBe(antes + 1);
      const panel = el(f).querySelector('.cierre-resumen')!;
      const texto = panel.textContent ?? '';
      expect(texto).toContain('Resumen del cierre de Octubre de 2026');
      expect(texto).toContain('Según las ventas');
      expect(texto).toContain('Bs 3.600,00');
      expect(texto).toContain('Bs 9.000,00');
      const valores = Array.from(panel.querySelectorAll('dd'));
      const margen = valores.find((d) => d.textContent?.includes('4.100,50'))!;
      expect(margen.textContent).toContain('+Bs 4.100,50');
      expect(margen.classList).toContain('ganancia');
      const utilidad = valores.find((d) => d.textContent?.includes('120,00'))!;
      expect(utilidad.textContent).toContain('−Bs 120,00');
      expect(utilidad.classList).toContain('perdida');
    });

    it('el resumen y cada mes cerrado enlazan al estado de resultados con su mes, solo con permiso', async () => {
      const f = crear();
      await asentar(f);
      const enlaces = () =>
        Array.from(el(f).querySelectorAll('a')).filter((a) =>
          a.textContent?.includes('Ver estado de resultados'),
        );
      // Dos meses cerrados (agosto y septiembre) en la tabla.
      expect(enlaces().length).toBe(2);
      expect(enlaces()[0].getAttribute('href')).toContain('mes=2026-09');
      await interno(f).cerrar(octubre);
      f.detectChanges();
      const panel = el(f).querySelector('.cierre-resumen')!;
      const enlace = Array.from(panel.querySelectorAll('a')).find((a) =>
        a.textContent?.includes('Ver estado de resultados'),
      )!;
      expect(enlace.getAttribute('href')).toContain(
        '/analisis/estado-resultados',
      );
      expect(enlace.getAttribute('href')).toContain('mes=2026-10');

      TestBed.resetTestingModule();
      const g = crear({ permisos: ['cierre_mensual'] });
      await asentar(g);
      expect(
        Array.from(el(g).querySelectorAll('a')).some((a) =>
          a.textContent?.includes('Ver estado de resultados'),
        ),
      ).toBeFalse();
    });

    it('el resumen se puede descartar', async () => {
      const f = crear();
      await asentar(f);
      await interno(f).cerrar(octubre);
      f.detectChanges();
      (
        Array.from(el(f).querySelectorAll('button')).find((b) =>
          b.textContent?.includes('Descartar'),
        ) as HTMLButtonElement
      ).click();
      f.detectChanges();
      expect(el(f).querySelector('.cierre-resumen')).toBeNull();
    });

    it('el 400 («no cuadra») queda visible en la pantalla con el enlace al cuadre, y la lista se vuelve a pedir', async () => {
      const f = crear({
        cierre: error400(
          'No se puede cerrar 10/2026: no cuadra el inventario. Revise el control de cuadre.',
        ),
      });
      await asentar(f);
      const antes = listar.calls.count();
      await interno(f).cerrar(octubre);
      f.detectChanges();
      expect(aviso.errorApi).toHaveBeenCalled();
      expect(el(f).querySelector('.cierre-resumen')).toBeNull();
      const error = el(f).querySelector('.cierre-error')!;
      expect(error.textContent).toContain('No se pudo cerrar Octubre de 2026');
      expect(error.textContent).toContain('no cuadra el inventario');
      const enlace = error.querySelector('a');
      expect(enlace?.getAttribute('href')).toBe(
        '/contabilidad/cuadre?mes=2026-10',
      );
      expect(error.textContent).not.toContain('Ir a Mi negocio');
      expect(listar.calls.count()).toBe(antes + 1);
    });

    it('si el 400 habla del prorrateo ofrece ir a «Mi negocio» (con negocio.ver)', async () => {
      const f = crear({
        cierre: error400('Los porcentajes del prorrateo deben sumar 100.'),
      });
      await asentar(f);
      await interno(f).cerrar(octubre);
      f.detectChanges();
      const enlaces = Array.from(el(f).querySelectorAll('.cierre-error a')).map(
        (a) => a.getAttribute('href'),
      );
      expect(enlaces).toContain('/configuracion/negocio');
      TestBed.resetTestingModule();
      const sin = crear({
        cierre: error400('Los porcentajes del prorrateo deben sumar 100.'),
        permisos: ['cierre_mensual'],
      });
      await asentar(sin);
      await interno(sin).cerrar(octubre);
      sin.detectChanges();
      expect(el(sin).querySelectorAll('.cierre-error a').length).toBe(0);
    });

    it('sin respuesta recarga la lista, avisa que se revise el estado y no muestra el resumen ni el error', async () => {
      const f = crear({ cierre: sinRespuesta() });
      await asentar(f);
      const antes = listar.calls.count();
      await interno(f).cerrar(octubre);
      f.detectChanges();
      expect(aviso.error).toHaveBeenCalledWith(
        'No hubo respuesta: revise el estado del mes en la lista antes de intentar de nuevo.',
      );
      expect(aviso.errorApi).not.toHaveBeenCalled();
      expect(listar.calls.count()).toBe(antes + 1);
      expect(el(f).querySelector('.cierre-resumen')).toBeNull();
      expect(el(f).querySelector('.cierre-error')).toBeNull();
    });

    it('un doble clic no cierra dos veces', async () => {
      const respuesta = new Subject<Cierre>();
      const f = crear({ cierre: respuesta });
      await asentar(f);
      const primero = interno(f).cerrar(octubre);
      // Deja que la confirmación y la llamada arranquen.
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      f.detectChanges();
      void interno(f).cerrar(octubre);
      expect(boton(f, 'Cerrar Octubre de 2026')?.disabled).toBeTrue();
      respuesta.next(RESUMEN);
      respuesta.complete();
      await primero;
      expect(cerrar).toHaveBeenCalledTimes(1);
    });
  });

  describe('reabrir', () => {
    it('pide el motivo (hasta 500) con la advertencia de que se borra el resultado guardado', async () => {
      const f = crear();
      await asentar(f);
      await interno(f).reabrir(septiembre);
      const [componente, config] = abrir.calls.mostRecent().args;
      expect(componente).toBe(MotivoDialogComponent);
      expect(config.data.maxLength).toBe(500);
      expect(config.data.titulo).toBe('Reabrir Septiembre de 2026');
      expect(config.data.advertencia).toContain(
        'Se borra el resultado guardado',
      );
      expect(config.data.advertencia).toContain('vigentes en ese momento');
    });

    it('con motivo reabre el mes, avisa y vuelve a pedir la lista', async () => {
      const f = crear();
      await asentar(f);
      const antes = listar.calls.count();
      await interno(f).reabrir(septiembre);
      expect(reabrir).toHaveBeenCalledWith('2026-09', 'Faltaba una compra');
      expect(aviso.exito).toHaveBeenCalledWith(
        'Septiembre de 2026 se reabrió.',
      );
      expect(listar.calls.count()).toBe(antes + 1);
    });

    it('reabrir quita el resumen de un cierre anterior', async () => {
      const f = crear();
      await asentar(f);
      await interno(f).cerrar(octubre);
      f.detectChanges();
      expect(el(f).querySelector('.cierre-resumen')).not.toBeNull();
      await interno(f).reabrir(septiembre);
      f.detectChanges();
      expect(el(f).querySelector('.cierre-resumen')).toBeNull();
    });

    it('si se cierra el diálogo sin motivo no reabre', async () => {
      const f = crear({ motivoReapertura: null });
      await asentar(f);
      await interno(f).reabrir(septiembre);
      expect(reabrir).not.toHaveBeenCalled();
    });

    it('el 400 sale con el texto del backend, sin enlace al cuadre, y la lista se vuelve a pedir', async () => {
      const f = crear({
        reapertura: error400(
          'Solo se reabre el último mes cerrado: reabra primero 10/2026.',
        ),
      });
      await asentar(f);
      const antes = listar.calls.count();
      await interno(f).reabrir(septiembre);
      f.detectChanges();
      const error = el(f).querySelector('.cierre-error')!;
      expect(error.textContent).toContain(
        'No se pudo reabrir Septiembre de 2026',
      );
      expect(error.textContent).toContain(
        'Solo se reabre el último mes cerrado',
      );
      expect(error.querySelector('a')).toBeNull();
      expect(listar.calls.count()).toBe(antes + 1);
    });

    it('sin respuesta recarga la lista y avisa que se revise el estado', async () => {
      const f = crear({ reapertura: sinRespuesta() });
      await asentar(f);
      const antes = listar.calls.count();
      await interno(f).reabrir(septiembre);
      expect(aviso.error).toHaveBeenCalledWith(
        'No hubo respuesta: revise el estado del mes en la lista antes de intentar de nuevo.',
      );
      expect(listar.calls.count()).toBe(antes + 1);
    });
  });
});

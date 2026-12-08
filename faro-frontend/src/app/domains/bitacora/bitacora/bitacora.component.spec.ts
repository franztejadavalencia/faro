import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import { es } from 'date-fns/locale';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { of } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { usuarioDePrueba } from '../../../../testing/usuario-prueba';
import { Pagina } from '@models/http/pagina.model';
import { AvisoService } from '@services/sistema/aviso.service';
import { UsuarioService } from '../../usuario/services/usuario.service';
import { RegistroBitacora } from '../models/bitacora.model';
import { BitacoraService } from '../services/bitacora.service';
import { BitacoraComponent, OpcionEvento } from './bitacora.component';

const REGISTRO: RegistroBitacora = {
  id: 7,
  fecha: '2026-12-08T14:30:00.000Z',
  evento: 'CIERRE_MES',
  usuario: { id: 1, nombre: 'Dueño de la demo' },
  ip: '127.0.0.1',
  detalle: { mes: '2026-11', motivo: '<b>x</b>', porcentajes: ['a', 'b'] },
  url: '/api/cierre/cerrar',
  metodo: 'POST',
};
const pagina = (
  items: RegistroBitacora[],
  total = items.length,
): Pagina<RegistroBitacora> => ({
  items,
  total,
  pagina: 1,
  tamano: 50,
});

interface Interno {
  form: BitacoraComponent['form'];
  opcionesEvento: () => OpcionEvento[];
  fechasInvalidas: () => boolean;
  buscar(): void;
  limpiar(): void;
  cambiarPagina(e: { pageIndex: number }): void;
}

describe('BitacoraComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let listar: jasmine.Spy;
  let navigate: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  async function crear(
    consulta: Record<string, string> = {},
    items = [REGISTRO],
  ) {
    listar = jasmine
      .createSpy('listar')
      .and.returnValue(of(pagina(items, 120)));
    aviso = jasmine.createSpyObj('AvisoService', ['error', 'errorApi']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideDateFnsAdapter(),
        { provide: MAT_DATE_LOCALE, useValue: es },
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(consulta) },
          },
        },
        {
          provide: BitacoraService,
          useValue: {
            listar,
            eventos: () => of(['CIERRE_MES', 'CAMBIO_PERMISOS', 'RARO']),
          },
        },
        {
          provide: UsuarioService,
          useValue: { listar: () => of([usuarioDePrueba()]) },
        },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(BitacoraComponent);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return { f, c: f.componentInstance as unknown as Interno };
  }
  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;
  const boton = (f: { nativeElement: unknown }, texto: string) =>
    Array.from(el(f).querySelectorAll('button')).find((b) =>
      b.textContent?.includes(texto),
    ) as HTMLButtonElement | undefined;

  it('al abrirse consulta la primera página, de 50, sin filtros', async () => {
    await crear();
    expect(listar).toHaveBeenCalledOnceWith({
      idUsuario: null,
      evento: null,
      desde: null,
      hasta: null,
      pagina: 1,
      tamano: 50,
    });
  });

  it('muestra el evento con su etiqueta en español y la fecha en la zona del negocio', async () => {
    const { f } = await crear();
    const fila = el(f).querySelector('tr.bitacora-fila') as HTMLElement;
    expect(fila.textContent).toContain('Cierre de mes');
    expect(fila.textContent).toContain('Dueño de la demo');
    expect(fila.textContent).toContain('08/12/2026 10:30:00');
  });

  it('los filtros de la URL se aplican al formulario y a la consulta', async () => {
    await crear({
      idUsuario: '3',
      evento: 'CIERRE_MES',
      desde: '2026-12-01',
      hasta: '2026-12-31',
      pagina: '2',
    });
    expect(listar).toHaveBeenCalledOnceWith({
      idUsuario: 3,
      evento: 'CIERRE_MES',
      desde: '2026-12-01',
      hasta: '2026-12-31',
      pagina: 2,
      tamano: 50,
    });
  });

  it('«Buscar» manda los filtros al servidor, los pone en la URL y vuelve a la página 1', async () => {
    const { f, c } = await crear({ pagina: '3' });
    listar.calls.reset();
    navigate.calls.reset();
    c.form.patchValue({
      evento: 'CAMBIO_PERMISOS',
      desde: new Date(2026, 11, 1),
      idUsuario: 1,
    });
    c.buscar();
    await f.whenStable();
    expect(listar).toHaveBeenCalledOnceWith({
      idUsuario: 1,
      evento: 'CAMBIO_PERMISOS',
      desde: '2026-12-01',
      hasta: null,
      pagina: 1,
      tamano: 50,
    });
    const { queryParams } = navigate.calls.mostRecent().args[1];
    expect(queryParams).toEqual({
      idUsuario: 1,
      evento: 'CAMBIO_PERMISOS',
      desde: '2026-12-01',
      hasta: null,
      pagina: null,
    });
  });

  it('«desde» posterior a «hasta» no consulta y lo dice', async () => {
    const { f, c } = await crear();
    listar.calls.reset();
    c.form.patchValue({
      desde: new Date(2026, 11, 10),
      hasta: new Date(2026, 11, 1),
    });
    c.buscar();
    await f.whenStable();
    f.detectChanges();
    expect(listar).not.toHaveBeenCalled();
    expect(c.fechasInvalidas()).toBeTrue();
    expect(el(f).textContent).toContain('no puede ser posterior');
  });

  it('cambiar de página pide esa página', async () => {
    const { f, c } = await crear();
    listar.calls.reset();
    c.cambiarPagina({ pageIndex: 1 });
    await f.whenStable();
    expect(listar.calls.mostRecent().args[0].pagina).toBe(2);
  });

  it('expandir una fila muestra el detalle como texto, sin interpretarlo como HTML', async () => {
    const { f } = await crear();
    expect(el(f).querySelector('.bitacora-detalle')).toBeNull();
    boton(f, '')?.click();
    (
      el(f).querySelector(
        'button[aria-label="Ver el detalle"]',
      ) as HTMLButtonElement
    ).click();
    f.detectChanges();
    const detalle = el(f).querySelector('.bitacora-detalle') as HTMLElement;
    expect(detalle.textContent).toContain('2026-11');
    expect(detalle.textContent).toContain('<b>x</b>');
    expect(detalle.querySelector('b')).toBeNull();
    expect(detalle.textContent).toContain('a, b');
    expect(detalle.textContent).toContain('POST /api/cierre/cerrar');
  });

  it('los eventos del filtro salen con etiqueta y, si falta, con el código', async () => {
    const { c } = await crear();
    expect(c.opcionesEvento().map((e) => e.etiqueta)).toEqual([
      'Cambio de permisos',
      'Cierre de mes',
      'RARO',
    ]);
  });

  it('«Limpiar filtros» vuelve a consultar sin nada', async () => {
    const { f, c } = await crear({ evento: 'CIERRE_MES' });
    listar.calls.reset();
    c.limpiar();
    await f.whenStable();
    expect(listar).toHaveBeenCalledOnceWith({
      idUsuario: null,
      evento: null,
      desde: null,
      hasta: null,
      pagina: 1,
      tamano: 50,
    });
  });

  it('sin eventos lo dice', async () => {
    const { f } = await crear({}, []);
    expect(el(f).textContent).toContain('No hay eventos');
  });
});

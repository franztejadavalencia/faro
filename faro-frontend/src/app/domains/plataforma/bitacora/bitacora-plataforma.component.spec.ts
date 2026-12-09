import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { es } from 'date-fns/locale';
import { of } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { AvisoService } from '@services/sistema/aviso.service';
import { ETIQUETAS_EVENTOS } from '../../bitacora/utils/etiquetas-eventos';
import { RegistroBitacoraPlataforma } from '../models/plataforma.model';
import { PlataformaService } from '../services/plataforma.service';
import { EVENTOS_PLATAFORMA } from '../utils/eventos-plataforma';
import { BitacoraPlataformaComponent } from './bitacora-plataforma.component';

const REGISTRO: RegistroBitacoraPlataforma = {
  id: 5,
  fecha: '2026-12-08T14:30:00.000Z',
  evento: 'NEGOCIO_SUSPENDIDO',
  usuario: { id: 1, nombre: 'Admin' },
  idNegocio: 4,
  negocio: 'Tienda Demo',
  ip: '127.0.0.1',
  detalle: { actor: 'PLATAFORMA', motivo: 'Revisión' },
  url: '/api/plataforma/negocios/4/suspender',
  metodo: 'POST',
};

interface Interno {
  form: BitacoraPlataformaComponent['form'];
  buscar(): void;
  quitarNegocio(): void;
}

describe('BitacoraPlataformaComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let bitacora: jasmine.Spy;
  let navigate: jasmine.Spy;

  async function crear(
    consulta: Record<string, string> = {},
    items = [REGISTRO],
  ) {
    bitacora = jasmine
      .createSpy('bitacora')
      .and.returnValue(
        of({ items, total: items.length, pagina: 1, tamano: 50 }),
      );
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
        { provide: PlataformaService, useValue: { bitacora } },
        {
          provide: AvisoService,
          useValue: jasmine.createSpyObj('AvisoService', ['errorApi']),
        },
      ],
    });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(BitacoraPlataformaComponent);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return { f, c: f.componentInstance as unknown as Interno };
  }
  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;

  it('muestra el evento en español con el nombre del negocio', async () => {
    const { f } = await crear();
    const fila = el(f).querySelector('tr.bitacora-fila') as HTMLElement;
    expect(fila.textContent).toContain('Negocio suspendido');
    expect(fila.textContent).toContain('Tienda Demo');
    expect(el(f).querySelector('mat-chip')).toBeNull();
  });

  it('toma los filtros de la URL y muestra el chip del negocio', async () => {
    const { f } = await crear({
      idNegocio: '4',
      evento: 'NEGOCIO_SUSPENDIDO',
      desde: '2026-12-01',
    });
    expect(bitacora).toHaveBeenCalledOnceWith({
      idNegocio: 4,
      evento: 'NEGOCIO_SUSPENDIDO',
      desde: '2026-12-01',
      hasta: null,
      pagina: 1,
      tamano: 50,
    });
    expect(el(f).querySelector('mat-chip')?.textContent).toContain(
      'Tienda Demo',
    );
  });

  it('sin filas, el chip muestra el número del negocio', async () => {
    const { f } = await crear({ idNegocio: '4' }, []);
    expect(el(f).querySelector('mat-chip')?.textContent).toContain('N.º 4');
  });

  it('quitar el chip consulta sin negocio y limpia la URL', async () => {
    const { f, c } = await crear({ idNegocio: '4' });
    c.quitarNegocio();
    await f.whenStable();
    f.detectChanges();
    expect(bitacora.calls.mostRecent().args[0].idNegocio).toBeNull();
    expect(
      navigate.calls.mostRecent().args[1].queryParams.idNegocio,
    ).toBeNull();
    expect(el(f).querySelector('mat-chip')).toBeNull();
  });

  it('«desde» posterior a «hasta» no consulta', async () => {
    const { c } = await crear();
    bitacora.calls.reset();
    c.form.patchValue({
      desde: new Date(2026, 11, 10),
      hasta: new Date(2026, 11, 1),
    });
    c.buscar();
    expect(bitacora).not.toHaveBeenCalled();
  });

  it('la fila se expande con los datos del evento como texto', async () => {
    const { f } = await crear();
    (
      el(f).querySelector('[aria-label="Ver el detalle"]') as HTMLButtonElement
    ).click();
    f.detectChanges();
    expect(el(f).querySelector('.bitacora-detalle')?.textContent).toContain(
      'Revisión',
    );
  });

  it('cada evento del filtro tiene etiqueta y ninguno es comercial', () => {
    for (const codigo of EVENTOS_PLATAFORMA) {
      expect(ETIQUETAS_EVENTOS[codigo]).withContext(codigo).toBeDefined();
    }
    for (const comercial of [
      'CIERRE_MES',
      'ANULACION_DOCUMENTO',
      'CAMBIO_REGIMEN',
    ]) {
      expect(EVENTOS_PLATAFORMA).not.toContain(comercial);
    }
  });
});

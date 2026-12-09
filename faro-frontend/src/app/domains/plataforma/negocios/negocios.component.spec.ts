import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { of } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { negocioDePrueba } from '../../../../testing/negocio-admin-prueba';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { NegocioAdmin } from '../models/plataforma.model';
import { PlataformaService } from '../services/plataforma.service';
import { NegociosComponent } from './negocios.component';

describe('NegociosComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let negocios: jasmine.Spy;
  let navigate: jasmine.Spy;
  let abrir: jasmine.Spy;

  async function crear(
    items: NegocioAdmin[] = [negocioDePrueba()],
    {
      consulta = {} as Record<string, string>,
      editar = true,
      verBitacora = true,
      intentado = true,
    } = {},
  ) {
    negocios = jasmine
      .createSpy('negocios')
      .and.returnValue(
        of({ items, total: items.length, pagina: 1, tamano: 50 }),
      );
    abrir = jasmine
      .createSpy('open')
      .and.returnValue({ afterClosed: () => of(intentado) });
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(consulta) },
          },
        },
        { provide: PlataformaService, useValue: { negocios } },
        {
          provide: SessionService,
          useValue: {
            puedeEditar: () => editar,
            puedeVer: () => verBitacora,
          },
        },
        {
          provide: AvisoService,
          useValue: jasmine.createSpyObj('AvisoService', ['errorApi']),
        },
      ],
    });
    TestBed.overrideProvider(MatDialog, { useValue: { open: abrir } });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(NegociosComponent);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;
  const accion = (f: { nativeElement: unknown }, etiqueta: string) =>
    el(f).querySelector(`[aria-label="${etiqueta}"]`) as HTMLElement | null;
  const ACCIONES = [
    'Suspender negocio',
    'Activar negocio',
    'Restablecer clave del dueño',
    'Desbloquear al dueño',
    'Restablecer 2FA del dueño',
  ];
  const visibles = (f: { nativeElement: unknown }) =>
    ACCIONES.filter((a) => accion(f, a));

  it('un negocio activo ofrece suspender y la clave del dueño', async () => {
    const f = await crear();
    expect(visibles(f)).toEqual([
      'Suspender negocio',
      'Restablecer clave del dueño',
    ]);
    expect(el(f).textContent).toContain('Tienda Demo');
    expect(el(f).textContent).toContain('NIT 123456');
  });

  it('suspendido, con el dueño bloqueado y con 2FA, ofrece lo que le aplica', async () => {
    const f = await crear([
      negocioDePrueba(
        { estado: 'SUSPENDIDO' },
        { bloqueado: true, dosFactores: true },
      ),
    ]);
    expect(visibles(f)).toEqual([
      'Activar negocio',
      'Restablecer clave del dueño',
      'Desbloquear al dueño',
      'Restablecer 2FA del dueño',
    ]);
  });

  it('sin dueño no ofrece las acciones del dueño', async () => {
    const f = await crear([negocioDePrueba({ dueno: null })]);
    expect(visibles(f)).toEqual(['Suspender negocio']);
  });

  it('sin permiso de editar ni de bitácora no hay acciones ni enlace', async () => {
    const f = await crear(undefined, { editar: false, verBitacora: false });
    expect(visibles(f)).toEqual([]);
    expect(accion(f, 'Ver en la bitácora')).toBeNull();
  });

  it('enlaza la bitácora filtrada por el negocio', async () => {
    const f = await crear();
    expect(accion(f, 'Ver en la bitácora')?.getAttribute('href')).toBe(
      '/plataforma/bitacora?idNegocio=1',
    );
  });

  it('los filtros de la URL van a la consulta', async () => {
    await crear(undefined, {
      consulta: { estado: 'SUSPENDIDO', q: 'demo' },
    });
    expect(negocios).toHaveBeenCalledOnceWith({
      estado: 'SUSPENDIDO',
      q: 'demo',
      pagina: 1,
      tamano: 50,
    });
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual({
      estado: 'SUSPENDIDO',
      q: 'demo',
      pagina: null,
    });
  });

  it('la acción abre el diálogo sin cierre accidental y, si llamó a la API, recarga', async () => {
    const f = await crear();
    accion(f, 'Suspender negocio')?.click();
    await f.whenStable();
    const opciones = abrir.calls.mostRecent().args[1];
    expect(opciones.data.accion).toBe('SUSPENDER');
    expect(opciones.disableClose).toBeTrue();
    expect(opciones.closeOnNavigation).toBeFalse();
    expect(negocios).toHaveBeenCalledTimes(2);
  });

  it('si se canceló sin llamar, no recarga', async () => {
    const f = await crear(undefined, { intentado: false });
    accion(f, 'Suspender negocio')?.click();
    await f.whenStable();
    expect(negocios).toHaveBeenCalledTimes(1);
  });

  it('la fila se expande con la fecha de inicio y la valuación', async () => {
    const f = await crear();
    expect(el(f).querySelector('.negocios-detalle')).toBeNull();
    accion(f, 'Ver más datos')?.click();
    f.detectChanges();
    const detalle = el(f).querySelector('.negocios-detalle')?.textContent;
    expect(detalle).toContain('junio 2026');
    expect(detalle).toContain('PPP');
  });
});

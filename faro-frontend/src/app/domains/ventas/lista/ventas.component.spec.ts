import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import { provideRouter } from '@angular/router';
import { es } from 'date-fns/locale';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { hoyEnNegocio } from '@shared/utils/fecha-negocio.util';
import { UsuarioService } from '../../usuario/services/usuario.service';
import { VentaResumen } from '../models/venta.model';
import { VentaService } from '../services/venta.service';
import { VentasComponent } from './ventas.component';

const POS: VentaResumen = {
  idVenta: 3,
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
};
const ANULADA: VentaResumen = {
  ...POS,
  idVenta: 4,
  numero: 4,
  tipo: 'RESUMEN',
  medioPago: 'BANCO',
  anulado: true,
  motivoAnulacion: 'Cobro duplicado',
};
const RESUMEN = { cantidad: 1, totalBruto: '40.00', totalNeto: '33.60' };

describe('VentasComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let listar: jasmine.Spy;
  let usuarios: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(opts: { crear?: boolean; verUsuarios?: boolean } = {}) {
    const { crear: puede = true, verUsuarios = true } = opts;
    listar = jasmine.createSpy('listar').and.callFake((f) => {
      const items = f.incluirAnulados ? [POS, ANULADA] : [POS];
      return of({
        items,
        total: items.length,
        pagina: 1,
        tamano: 50,
        resumen: RESUMEN,
      });
    });
    usuarios = jasmine.createSpy('usuarios').and.returnValue(
      of([
        { idUsuario: 2, nombre: 'Rosa Quispe', activo: true },
        { idUsuario: 5, nombre: 'Luis Mamani', activo: false },
      ]),
    );
    aviso = jasmine.createSpyObj('AvisoService', ['error', 'errorApi']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideDateFnsAdapter(),
        { provide: MAT_DATE_LOCALE, useValue: es },
        provideRouter([]),
        { provide: VentaService, useValue: { listar } },
        { provide: UsuarioService, useValue: { listar: usuarios } },
        {
          provide: SessionService,
          useValue: { puedeCrear: () => puede, puedeVer: () => verUsuarios },
        },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(VentasComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  interface Interno {
    form: VentasComponent['form'];
    buscar(): void;
    limpiar(): void;
    hoy(): void;
    esteMes(): void;
    cambiarPagina(e: { pageIndex: number }): void;
  }
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;

  it('al abrir no manda fechas: el backend usa hoy sin anuladas, y la pantalla lo dice', async () => {
    const f = crear();
    await asentar(f);
    const filtro = listar.calls.mostRecent().args[0];
    expect(filtro.desde).toBeUndefined();
    expect(filtro.hasta).toBeUndefined();
    expect(filtro.incluirAnulados).toBeUndefined();
    expect(el(f).textContent).toContain('ventas de hoy, sin las anuladas');
    expect(el(f).querySelectorAll('tr.mat-mdc-row').length).toBe(1);
  });

  it('muestra número, fecha, tipo, vendedor, pago, líneas, cobrado y venta neta', async () => {
    const f = crear();
    await asentar(f);
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('09/12/2026');
    expect(texto).toContain('Punto de venta');
    expect(texto).toContain('Rosa Quispe');
    expect(texto).toContain('Efectivo');
    expect(texto).toContain('Bs 40,00');
    expect(texto).toContain('Bs 33,60');
    // El costo no está en la lista.
    expect(texto).not.toContain('Bs 20,00');
    expect(
      el(f)
        .querySelector('a[aria-label="Ver la venta 3"]')
        ?.getAttribute('href'),
    ).toBe('/ventas/3');
  });

  it('muestra el resumen de todo el filtro, sin contar las anuladas', async () => {
    const f = crear();
    await asentar(f);
    const resumen = el(f).querySelector('.ventas-resumen')?.textContent ?? '';
    expect(resumen).toContain('Ventas');
    expect(resumen).toContain('Cobrado');
    expect(resumen).toContain('Bs 40,00');
    expect(resumen).toContain('Venta neta');
    expect(resumen).toContain('Bs 33,60');
    expect(el(f).textContent).toContain('no cuenta las ventas anuladas');
  });

  it('«Hoy» y «Este mes» ponen el rango del día de La Paz y consultan', async () => {
    const f = crear();
    await asentar(f);
    const hoy = hoyEnNegocio();
    interno(f).hoy();
    await asentar(f);
    let filtro = listar.calls.mostRecent().args[0];
    expect(filtro.desde).toBe(hoy);
    expect(filtro.hasta).toBe(hoy);
    interno(f).esteMes();
    await asentar(f);
    filtro = listar.calls.mostRecent().args[0];
    expect(filtro.desde).toBe(`${hoy.slice(0, 8)}01`);
    expect(filtro.hasta).toBe(hoy);
    expect(filtro.pagina).toBe(1);
  });

  it('con «Ver también las anuladas» muestra el estado con ícono y texto', async () => {
    const f = crear();
    await asentar(f);
    interno(f).form.patchValue({ incluirAnulados: true });
    interno(f).buscar();
    await asentar(f);
    expect(listar.calls.mostRecent().args[0].incluirAnulados).toBeTrue();
    expect(el(f).querySelector('.ventas-anulada')?.textContent).toContain(
      'Anulada',
    );
    expect(el(f).querySelector('.ventas-anulada mat-icon')).not.toBeNull();
    expect(el(f).textContent).toContain('QR (banco)');
    expect(el(f).textContent).toContain('Resumida');
  });

  it('filtra por empleado, tipo y rango, vuelve a la página 1; limpiar vuelve a hoy', async () => {
    const f = crear();
    await asentar(f);
    interno(f).cambiarPagina({ pageIndex: 2 });
    interno(f).form.patchValue({
      desde: new Date(2026, 10, 1),
      hasta: new Date(2026, 10, 30),
      idUsuario: 2,
      tipo: 'POS',
    });
    interno(f).buscar();
    await asentar(f);
    let filtro = listar.calls.mostRecent().args[0];
    expect(filtro.desde).toBe('2026-11-01');
    expect(filtro.hasta).toBe('2026-11-30');
    expect(filtro.idUsuario).toBe(2);
    expect(filtro.tipo).toBe('POS');
    expect(filtro.pagina).toBe(1);
    interno(f).limpiar();
    await asentar(f);
    filtro = listar.calls.mostRecent().args[0];
    expect(filtro.desde).toBeUndefined();
    expect(filtro.idUsuario).toBeUndefined();
  });

  it('no consulta si «desde» es posterior a «hasta»', async () => {
    const f = crear();
    await asentar(f);
    const antes = listar.calls.count();
    interno(f).form.patchValue({
      desde: new Date(2026, 11, 10),
      hasta: new Date(2026, 11, 1),
    });
    interno(f).buscar();
    f.detectChanges();
    expect(listar.calls.count()).toBe(antes);
    expect(el(f).querySelector('[role="alert"]')).not.toBeNull();
  });

  it('«Venta manual» solo aparece con permiso de crear', async () => {
    const con = crear();
    await asentar(con);
    const nueva = Array.from(el(con).querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Venta manual'),
    );
    expect(nueva?.getAttribute('href')).toBe('/ventas/nueva');
    TestBed.resetTestingModule();
    const sin = crear({ crear: false });
    await asentar(sin);
    expect(el(sin).textContent).not.toContain('Venta manual');
  });

  it('el filtro por empleado incluye a los dados de baja y solo existe con usuarios.ver', async () => {
    const f = crear();
    await asentar(f);
    expect(usuarios).toHaveBeenCalledWith('TODOS');
    expect(el(f).textContent).toContain('Empleado');
    TestBed.resetTestingModule();
    const sin = crear({ verUsuarios: false });
    await asentar(sin);
    expect(usuarios).not.toHaveBeenCalled();
    expect(el(sin).textContent).not.toContain('Empleado');
    expect(aviso.errorApi).not.toHaveBeenCalled();
  });

  it('un error al cargar se avisa', async () => {
    const f = crear();
    listar.and.returnValue(throwError(() => new Error('x')));
    interno(f).cambiarPagina({ pageIndex: 0 });
    await asentar(f);
    expect(aviso.errorApi).toHaveBeenCalled();
  });
});

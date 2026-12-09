import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import localeEs from '@angular/common/locales/es';
import {
  ComponentFixture,
  fakeAsync,
  TestBed,
  tick,
} from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { es } from 'date-fns/locale';
import { of, Subject, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { Producto } from '../../../catalogo/models/producto.model';
import { ProductoService } from '../../../catalogo/services/producto.service';
import { NegocioService } from '../../../negocio/services/negocio.service';
import { Ajuste } from '../../models/ajuste.model';
import { AjusteInventarioService } from '../../services/ajuste-inventario.service';
import { InventarioService } from '../../services/inventario.service';
import { hoyEnNegocio, MAX_LINEAS_AJUSTE } from '../../utils/ajuste.util';
import { AjusteFormComponent } from './ajuste-form.component';

const LACTEOS = { idLinea: 1, nombre: 'Lácteos', activa: true };
const LECHE: Producto = {
  idProducto: 7,
  codigo: 'L1',
  nombre: 'Leche',
  unidad: 'LITRO',
  precioVenta: '8.50',
  stockMinimo: '2.000',
  activo: true,
  linea: LACTEOS,
  stock: '12.500',
};
const PAN: Producto = {
  ...LECHE,
  idProducto: 8,
  codigo: 'P1',
  nombre: 'Pan',
  unidad: 'UNIDAD',
};
const CREADO: Ajuste = {
  idAjusteInventario: 21,
  numero: 5,
  fecha: '2026-12-08',
  tipo: 'MERMA',
  motivo: 'x',
  cantidadLineas: 1,
  anulado: false,
  motivoAnulacion: null,
  usuarioAnulacion: null,
  lineas: [],
};

interface Linea {
  clave: number;
  producto: Producto | null;
  encontrados: Producto[];
  cantidad: string;
  costo: string;
  stock: string | null;
  error: string | null;
}
interface Interno {
  form: AjusteFormComponent['form'];
  tipo(): string;
  lineas(): Linea[];
  opciones(): Map<number, Producto[]>;
  fechaInicio(): string | null;
  cambiarTipo(t: string): void;
  agregarLinea(): void;
  quitarLinea(clave: number): void;
  elegirProducto(clave: number, p: Producto | null): void;
  escribirProducto(clave: number, texto: string): void;
  escribirCantidad(clave: number, v: string): void;
  escribirCosto(clave: number, v: string): void;
  registrar(): Promise<void>;
}

describe('AjusteFormComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let crearAjuste: jasmine.Spy;
  let listar: jasmine.Spy;
  let stock: jasmine.Spy;
  let negocio: jasmine.Spy;
  let navegar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(
    opts: {
      inicial?: boolean;
      permisos?: string[];
      respuesta?: unknown;
    } = {},
  ) {
    const permisos = new Set(opts.permisos ?? ['inventario', 'negocio']);
    crearAjuste = jasmine
      .createSpy('crear')
      .and.returnValue(opts.respuesta ?? of(CREADO));
    listar = jasmine
      .createSpy('listar')
      .and.returnValue(
        of({ items: [LECHE, PAN], total: 2, pagina: 1, tamano: 20 }),
      );
    stock = jasmine.createSpy('stock').and.returnValue(
      of({
        items: [
          { idProducto: 99, codigo: 'L10', stock: '1.000' },
          { idProducto: 7, codigo: 'L1', stock: '12.500' },
        ],
        total: 2,
        pagina: 1,
        tamano: 100,
      }),
    );
    negocio = jasmine
      .createSpy('obtener')
      .and.returnValue(of({ fechaInicio: '2026-11-01' }));
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideDateFnsAdapter(),
        { provide: MAT_DATE_LOCALE, useValue: es },
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(
                opts.inicial ? { tipo: 'INICIAL' } : {},
              ),
            },
          },
        },
        { provide: AjusteInventarioService, useValue: { crear: crearAjuste } },
        { provide: ProductoService, useValue: { listar } },
        { provide: InventarioService, useValue: { stock } },
        { provide: NegocioService, useValue: { obtener: negocio } },
        {
          provide: SessionService,
          useValue: { puedeVer: (m: string) => permisos.has(m) },
        },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(AjusteFormComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const asentar = async (f: ComponentFixture<unknown>) => {
    await f.whenStable();
    f.detectChanges();
  };
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;
  /** Llena la primera línea. */
  function llenar(
    f: ComponentFixture<unknown>,
    producto: Producto,
    cantidad: string,
    costo = '',
    indice = 0,
  ) {
    const c = interno(f);
    while (c.lineas().length <= indice) c.agregarLinea();
    const clave = c.lineas()[indice].clave;
    c.elegirProducto(clave, producto);
    c.escribirCantidad(clave, cantidad);
    if (costo) c.escribirCosto(clave, costo);
  }
  const motivo = (f: ComponentFixture<unknown>, texto = 'Se cayó la caja') =>
    interno(f).form.controls.motivo.setValue(texto);

  describe('ajuste', () => {
    it('arranca con la fecha de hoy en La Paz, el selector de tipo y una línea', () => {
      const f = crear();
      const hoy = interno(f).form.controls.fecha.value;
      expect(hoy).not.toBeNull();
      const iso = hoyEnNegocio();
      expect(
        `${hoy!.getFullYear()}-${String(hoy!.getMonth() + 1).padStart(2, '0')}-${String(hoy!.getDate()).padStart(2, '0')}`,
      ).toBe(iso);
      expect(el(f).textContent).toContain('Tipo de ajuste');
      expect(interno(f).lineas().length).toBe(1);
      expect(el(f).textContent).toContain('1 de 500 líneas');
    });

    it('el costo no se pide en una salida y es opcional en un sobrante', () => {
      const f = crear();
      f.detectChanges();
      expect(el(f).textContent).not.toContain('Costo unitario');
      interno(f).cambiarTipo('SOBRANTE');
      f.detectChanges();
      expect(el(f).textContent).toContain('Costo unitario (opcional)');
    });

    it('registra una merma: envía fecha ISO, cantidad con punto y sin costo, y va al detalle', async () => {
      const f = crear();
      llenar(f, LECHE, '2,5', '9');
      motivo(f);
      await interno(f).registrar();
      const datos = crearAjuste.calls.mostRecent().args[0];
      expect(datos.tipo).toBe('MERMA');
      expect(datos.fecha).toBe(hoyEnNegocio());
      expect(datos.motivo).toBe('Se cayó la caja');
      expect(datos.lineas).toEqual([{ idProducto: 7, cantidad: '2.5' }]);
      expect(aviso.exito).toHaveBeenCalledWith('Ajuste registrado.');
      expect(navegar).toHaveBeenCalledWith(['/ajustes-inventario', 21]);
    });

    it('un sobrante envía el costo solo si se escribió', async () => {
      const f = crear();
      interno(f).cambiarTipo('SOBRANTE');
      llenar(f, LECHE, '1', '4,5');
      llenar(f, PAN, '2', '', 1);
      motivo(f);
      await interno(f).registrar();
      expect(crearAjuste.calls.mostRecent().args[0].lineas).toEqual([
        { idProducto: 7, cantidad: '1', costoUnitario: '4.5' },
        { idProducto: 8, cantidad: '2' },
      ]);
    });

    it('un producto va una sola vez: el buscador excluye los ya agregados', () => {
      const f = crear();
      const c = interno(f);
      c.agregarLinea();
      const [a, b] = c.lineas();
      c.elegirProducto(a.clave, LECHE);
      (
        c as unknown as {
          lineas: { update: (f: (l: Linea[]) => Linea[]) => void };
        }
      ).lineas.update((ls) =>
        ls.map((l) =>
          l.clave === b.clave ? { ...l, encontrados: [LECHE, PAN] } : l,
        ),
      );
      const deB = c.opciones().get(b.clave)!;
      expect(deB.map((p) => p.nombre)).toEqual(['Pan']);
      // La línea que ya tiene Leche la conserva entre sus opciones.
      expect(
        c
          .opciones()
          .get(a.clave)!
          .map((p) => p.nombre),
      ).toContain('Leche');
    });

    it('un producto por «Unidad» exige cantidad entera y no se envía', async () => {
      const f = crear();
      llenar(f, PAN, '2.5');
      motivo(f);
      await interno(f).registrar();
      f.detectChanges();
      expect(crearAjuste).not.toHaveBeenCalled();
      expect(el(f).textContent).toContain('debe ser un número entero');
      expect(aviso.error).toHaveBeenCalled();
    });

    it('por litro admite hasta 3 decimales y no más', async () => {
      const f = crear();
      llenar(f, LECHE, '1.2345');
      motivo(f);
      await interno(f).registrar();
      expect(crearAjuste).not.toHaveBeenCalled();
      interno(f).escribirCantidad(interno(f).lineas()[0].clave, '1.234');
      await interno(f).registrar();
      expect(crearAjuste).toHaveBeenCalledTimes(1);
    });

    it('exige motivo, producto y cantidad mayor que 0', async () => {
      const f = crear();
      await interno(f).registrar();
      f.detectChanges();
      expect(crearAjuste).not.toHaveBeenCalled();
      expect(el(f).textContent).toContain('Indique el motivo del ajuste.');
      expect(el(f).textContent).toContain('Elija un producto.');
      expect(el(f).textContent).toContain('Indique la cantidad.');
      llenar(f, LECHE, '0');
      motivo(f);
      await interno(f).registrar();
      f.detectChanges();
      expect(el(f).textContent).toContain('Debe ser mayor que 0.');
      expect(crearAjuste).not.toHaveBeenCalled();
    });

    it('al tope de 500 líneas no deja agregar más', () => {
      const f = crear();
      const c = interno(f);
      for (let i = 0; i < MAX_LINEAS_AJUSTE; i++) c.agregarLinea();
      expect(c.lineas().length).toBe(MAX_LINEAS_AJUSTE);
      f.detectChanges();
      expect(el(f).textContent).toContain('500 de 500 líneas');
      const boton = Array.from(el(f).querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Agregar línea'),
      );
      expect(boton?.disabled).toBeTrue();
    });

    it('quitar la última línea deja una vacía', () => {
      const f = crear();
      const c = interno(f);
      c.quitarLinea(c.lineas()[0].clave);
      expect(c.lineas().length).toBe(1);
    });

    it('la búsqueda de producto espera 300 ms, pide 20 activos y no busca con menos de 2 letras', fakeAsync(() => {
      const f = crear();
      const clave = interno(f).lineas()[0].clave;
      interno(f).escribirProducto(clave, 'l');
      tick(300);
      expect(listar).not.toHaveBeenCalled();
      interno(f).escribirProducto(clave, 'le');
      interno(f).escribirProducto(clave, 'lec');
      tick(299);
      expect(listar).not.toHaveBeenCalled();
      tick(1);
      expect(listar).toHaveBeenCalledTimes(1);
      expect(listar.calls.mostRecent().args[0]).toEqual({
        q: 'lec',
        tamano: 20,
      });
      expect(interno(f).lineas()[0].encontrados.length).toBe(2);
    }));
  });

  describe('guard de cambios sin enviar', () => {
    it('no pregunta si no se escribió nada y sí después de escribir', () => {
      const f = crear();
      expect(f.componentInstance.haySinEnviar()).toBeFalse();
      interno(f).escribirCantidad(interno(f).lineas()[0].clave, '3');
      expect(f.componentInstance.haySinEnviar()).toBeTrue();
    });

    it('tampoco pregunta después de registrar', async () => {
      const f = crear();
      llenar(f, LECHE, '1');
      motivo(f);
      await interno(f).registrar();
      expect(f.componentInstance.haySinEnviar()).toBeFalse();
    });

    it('en el inicial, el motivo por defecto no cuenta como cambio', () => {
      const f = crear({ inicial: true });
      expect(f.componentInstance.haySinEnviar()).toBeFalse();
    });
  });

  describe('conteo físico', () => {
    it('pide la cantidad contada y muestra el stock actual con inventario.ver', async () => {
      const f = crear();
      interno(f).cambiarTipo('CONTEO');
      llenar(f, LECHE, '10');
      await asentar(f);
      expect(stock).toHaveBeenCalledWith({ q: 'L1', tamano: 100 });
      const texto = el(f).textContent ?? '';
      expect(texto).toContain('Cantidad contada');
      expect(texto).toContain('Stock actual');
      expect(texto).toContain('12,500');
    });

    it('acepta contar cero y avisa cuántas líneas con diferencia se registraron', async () => {
      const f = crear({
        respuesta: of({ ...CREADO, tipo: 'CONTEO', lineas: [{}, {}] }),
      });
      interno(f).cambiarTipo('CONTEO');
      llenar(f, LECHE, '0');
      motivo(f, 'Conteo de diciembre');
      await interno(f).registrar();
      expect(crearAjuste.calls.mostRecent().args[0].lineas[0].cantidad).toBe(
        '0',
      );
      expect(aviso.exito).toHaveBeenCalledWith(
        'Conteo registrado: 2 líneas con diferencia.',
      );
    });

    it('sin inventario.ver no pide el stock, no muestra la columna y el conteo se registra igual', async () => {
      const f = crear({ permisos: ['negocio'] });
      interno(f).cambiarTipo('CONTEO');
      llenar(f, LECHE, '10');
      motivo(f);
      await asentar(f);
      expect(stock).not.toHaveBeenCalled();
      expect(el(f).textContent).not.toContain('Stock actual');
      await interno(f).registrar();
      expect(crearAjuste).toHaveBeenCalledTimes(1);
    });
  });

  describe('inventario inicial', () => {
    it('no tiene fecha editable: muestra la de inicio del negocio y el motivo por defecto', async () => {
      const f = crear({ inicial: true });
      await asentar(f);
      const texto = el(f).textContent ?? '';
      expect(negocio).toHaveBeenCalled();
      expect(texto).toContain('Cargar inventario inicial');
      expect(texto).toContain('1 de noviembre de 2026');
      expect(texto).toContain(
        'El inventario inicial lleva la fecha de inicio.',
      );
      expect(texto).toContain('en tandas');
      expect(el(f).querySelector('mat-datepicker-toggle')).toBeNull();
      expect(el(f).textContent).not.toContain('Tipo de ajuste');
      expect(interno(f).form.controls.motivo.value).toBe('Inventario inicial');
    });

    it('sin negocio.ver no pide el negocio y dice «la fecha de inicio del negocio»', async () => {
      const f = crear({ inicial: true, permisos: ['inventario'] });
      await asentar(f);
      expect(negocio).not.toHaveBeenCalled();
      expect(el(f).textContent).toContain('la fecha de inicio del negocio');
      expect(el(f).textContent).not.toContain('noviembre');
    });

    it('el costo es obligatorio por línea', async () => {
      const f = crear({ inicial: true });
      llenar(f, LECHE, '10');
      await interno(f).registrar();
      f.detectChanges();
      expect(crearAjuste).not.toHaveBeenCalled();
      expect(el(f).textContent).toContain('Indique el costo unitario.');
      expect(el(f).textContent).toContain('Costo unitario');
      expect(el(f).textContent).not.toContain('(opcional)');
    });

    it('envía el tipo INICIAL sin fecha, con el costo de cada línea', async () => {
      const f = crear({
        inicial: true,
        respuesta: of({ ...CREADO, tipo: 'INICIAL', lineas: [{}, {}] }),
      });
      llenar(f, LECHE, '10', '5,25');
      llenar(f, PAN, '20', '1', 1);
      await interno(f).registrar();
      const datos = crearAjuste.calls.mostRecent().args[0];
      expect(datos.tipo).toBe('INICIAL');
      expect('fecha' in datos).toBeFalse();
      expect(datos.motivo).toBe('Inventario inicial');
      expect(datos.lineas).toEqual([
        { idProducto: 7, cantidad: '10', costoUnitario: '5.25' },
        { idProducto: 8, cantidad: '20', costoUnitario: '1' },
      ]);
      expect(aviso.exito).toHaveBeenCalledWith(
        'Inventario inicial cargado: 2 productos.',
      );
    });

    it('calcula en vivo cuántas líneas lleva', () => {
      const f = crear({ inicial: true });
      interno(f).agregarLinea();
      interno(f).agregarLinea();
      f.detectChanges();
      expect(el(f).textContent).toContain('3 de 500 líneas');
    });
  });

  describe('errores del backend', () => {
    const MENSAJE =
      'Ya están en un inventario inicial vigente: «Leche». Anule ese ajuste para cargarlos de nuevo.';
    const error400 = (message: string) =>
      throwError(
        () => new HttpErrorResponse({ status: 400, error: { message } }),
      );

    it('el 400 que nombra un producto marca esa línea y conserva todas las demás', async () => {
      const f = crear({ inicial: true, respuesta: error400(MENSAJE) });
      llenar(f, LECHE, '10', '5');
      llenar(f, PAN, '20', '1', 1);
      await interno(f).registrar();
      f.detectChanges();
      const [leche, pan] = interno(f).lineas();
      expect(aviso.errorApi).toHaveBeenCalled();
      expect(leche.error).toBe(MENSAJE);
      expect(pan.error).toBeNull();
      // Se conserva todo para corregir y reenviar.
      expect(pan.cantidad).toBe('20');
      expect(leche.producto).toBe(LECHE);
      expect(el(f).querySelectorAll('.ajuste-linea-error').length).toBe(1);
      expect(el(f).textContent).toContain(MENSAJE);
      expect(navegar).not.toHaveBeenCalled();
      expect(f.componentInstance.haySinEnviar()).toBeTrue();
    });

    it('un 400 que no nombra productos solo va en el aviso', async () => {
      const f = crear({
        respuesta: error400('El mes de la fecha está cerrado.'),
      });
      llenar(f, LECHE, '2');
      motivo(f);
      await interno(f).registrar();
      expect(aviso.errorApi).toHaveBeenCalled();
      expect(
        interno(f)
          .lineas()
          .every((l) => l.error === null),
      ).toBeTrue();
    });

    it('al corregir una línea marcada se quita su marca', async () => {
      const f = crear({ inicial: true, respuesta: error400(MENSAJE) });
      llenar(f, LECHE, '10', '5');
      await interno(f).registrar();
      interno(f).escribirCantidad(interno(f).lineas()[0].clave, '11');
      expect(interno(f).lineas()[0].error).toBeNull();
    });

    it('sin respuesta (estado 0) no vacía el formulario y avisa que no se sabe si se registró', async () => {
      const f = crear({
        respuesta: throwError(
          () =>
            new HttpErrorResponse({
              status: 0,
              error: new ProgressEvent('error'),
            }),
        ),
      });
      llenar(f, LECHE, '2');
      motivo(f);
      await interno(f).registrar();
      expect(aviso.error).toHaveBeenCalledWith(
        'No sabemos si se registró: revise la lista de ajustes antes de volver a enviarlo.',
      );
      expect(aviso.errorApi).not.toHaveBeenCalled();
      expect(interno(f).lineas()[0].cantidad).toBe('2');
      expect(interno(f).form.controls.motivo.value).toBe('Se cayó la caja');
      expect(navegar).not.toHaveBeenCalled();
    });

    it('«Registrar» se deshabilita mientras envía y un segundo clic no repite el ajuste', async () => {
      const respuesta = new Subject<Ajuste>();
      const f = crear({ respuesta });
      llenar(f, LECHE, '2');
      motivo(f);
      const primero = interno(f).registrar();
      void interno(f).registrar();
      f.detectChanges();
      expect(crearAjuste).toHaveBeenCalledTimes(1);
      const boton = Array.from(el(f).querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Registrando'),
      );
      expect(boton?.disabled).toBeTrue();
      respuesta.next(CREADO);
      respuesta.complete();
      await primero;
      expect(navegar).toHaveBeenCalledTimes(1);
    });
  });
});

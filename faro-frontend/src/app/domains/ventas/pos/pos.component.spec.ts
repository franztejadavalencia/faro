import { HttpErrorResponse } from '@angular/common/http';
import {
  ComponentFixture,
  fakeAsync,
  TestBed,
  tick,
} from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { Producto } from '../../catalogo/models/producto.model';
import { ProductoService } from '../../catalogo/services/producto.service';
import { Comprobante, ResultadoVentaPos } from '../models/pos.model';
import { PosService } from '../services/pos.service';
import { PosComponent } from './pos.component';

const LINEA = { idLinea: 1, nombre: 'Varios', activa: true };
const base = {
  precioVenta: '1.00',
  stockMinimo: '0.000',
  activo: true,
  linea: LINEA,
};
const REFRESCO: Producto = {
  ...base,
  idProducto: 1,
  codigo: 'R1',
  nombre: 'Refresco',
  unidad: 'UNIDAD',
  precioVenta: '5.00',
  stock: '20.000',
};
const PAN: Producto = {
  ...base,
  idProducto: 2,
  codigo: 'P1',
  nombre: 'Pan',
  unidad: 'UNIDAD',
  precioVenta: '3.00',
  stock: '100.000',
};
const QUESO: Producto = {
  ...base,
  idProducto: 3,
  codigo: 'Q1',
  nombre: 'Queso',
  unidad: 'KILOGRAMO',
  precioVenta: '8.50',
  stock: '0.200',
};
const AGOTADO: Producto = {
  ...base,
  idProducto: 4,
  codigo: 'A1',
  nombre: 'Galleta',
  unidad: 'UNIDAD',
  stock: '0.000',
};
const CATALOGO = [REFRESCO, PAN, QUESO, AGOTADO];
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const COMPROBANTE = {
  idVenta: 31,
  numero: 8,
  lineas: [],
  total: '40.00',
} as unknown as Comprobante;
const NUEVA: ResultadoVentaPos = { comprobante: COMPROBANTE, repetida: false };

interface Linea {
  idProducto: number;
  cantidad: string;
  error: string | null;
}
interface Interno {
  busqueda(): string;
  resultados(): Producto[];
  lineas(): Linea[];
  medio: { set(m: string): void };
  recibido: { set(v: string): void };
  total(): string;
  bloqueado(): boolean;
  errores(): Map<number, string>;
  vueltoDe(): { tipo: string; monto: string } | null;
  alEscribir(t: string): void;
  alEnter(e: Event): void;
  moverActivo(e: Event, paso: 1 | -1): void;
  agregar(p: Producto): void;
  cambiarCantidad(id: number, v: string): void;
  masUno(id: number): void;
  menosUno(id: number): void;
  quitar(id: number): void;
  vaciar(): Promise<void>;
  cobrar(): Promise<void>;
  reenviar(): Promise<void>;
  alCerrarPestana(e: BeforeUnloadEvent): void;
}

describe('PosComponent', () => {
  let listar: jasmine.Spy;
  let crearVenta: jasmine.Spy;
  let confirmar: jasmine.Spy;
  let navegar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;
  const enter = () => new Event('keydown', { cancelable: true });
  // No se dispara un `beforeunload` real: Karma lo toma por una recarga de la página.
  const cierre = () => {
    const preventDefault = jasmine.createSpy('preventDefault');
    const evento = {
      preventDefault,
      returnValue: undefined,
    } as unknown as BeforeUnloadEvent;
    return { evento, preventDefault };
  };

  function crear(
    opts: {
      puedeCrear?: boolean;
      puedeBuscar?: boolean;
      respuesta?: unknown;
      buscar?: (q: string) => Observable<{ items: Producto[] }>;
    } = {},
  ) {
    const { puedeCrear = true, puedeBuscar = true } = opts;
    listar = jasmine.createSpy('listar').and.callFake((f: { q: string }) =>
      opts.buscar
        ? opts.buscar(f.q)
        : of({
            items: CATALOGO.filter(
              (p) =>
                p.codigo.toLowerCase().includes(f.q.toLowerCase()) ||
                p.nombre.toLowerCase().includes(f.q.toLowerCase()),
            ),
          }),
    );
    crearVenta = jasmine
      .createSpy('crearVenta')
      .and.returnValue(opts.respuesta ?? of(NUEVA));
    confirmar = jasmine.createSpy('confirmar').and.resolveTo(true);
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        { provide: ProductoService, useValue: { listar } },
        { provide: PosService, useValue: { crearVenta } },
        {
          provide: SessionService,
          useValue: {
            puedeCrear: () => puedeCrear,
            puedeVer: () => puedeBuscar,
          },
        },
        { provide: ConfirmacionService, useValue: { confirmar } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(PosComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;
  const boton = (f: ComponentFixture<unknown>, texto: string) =>
    Array.from(el(f).querySelectorAll('button')).find((b) =>
      b.textContent?.includes(texto),
    );
  const error400 = (message: string) =>
    throwError(
      () => new HttpErrorResponse({ status: 400, error: { message } }),
    );
  const sinRespuesta = () =>
    throwError(
      () =>
        new HttpErrorResponse({
          status: 0,
          error: new ProgressEvent('error'),
        }),
    );
  const ids = (f: ComponentFixture<unknown>) =>
    interno(f)
      .lineas()
      .map((l) => l.idProducto);

  describe('búsqueda', () => {
    it('espera 300 ms, no busca con menos de 2 letras y pide hasta 20 activos', fakeAsync(() => {
      const f = crear();
      interno(f).alEscribir('r');
      tick(300);
      expect(listar).not.toHaveBeenCalled();
      interno(f).alEscribir('re');
      interno(f).alEscribir('ref');
      tick(299);
      expect(listar).not.toHaveBeenCalled();
      tick(1);
      expect(listar).toHaveBeenCalledTimes(1);
      expect(listar.calls.mostRecent().args[0]).toEqual({
        q: 'ref',
        tamano: 20,
      });
      expect(
        interno(f)
          .resultados()
          .map((p) => p.nombre),
      ).toEqual(['Refresco']);
    }));

    it('muestra código, nombre, precio y stock en cada resultado', fakeAsync(() => {
      const f = crear();
      interno(f).alEscribir('pan');
      tick(300);
      f.detectChanges();
      const texto = el(f).querySelector('.pos-resultados')?.textContent ?? '';
      expect(texto).toContain('P1');
      expect(texto).toContain('Pan');
      expect(texto).toContain('Bs 3,00');
      expect(texto).toContain('Stock 100');
    }));

    it('un resultado sin stock lo avisa con ícono y texto', fakeAsync(() => {
      const f = crear();
      interno(f).alEscribir('a1');
      tick(300);
      f.detectChanges();
      const aviso = el(f).querySelector('.pos-resultados .pos-stock-aviso');
      expect(aviso?.textContent).toContain('Sin stock');
      expect(aviso?.querySelector('mat-icon')).not.toBeNull();
    }));

    it('Enter antes de los 300 ms agrega el producto del código exacto y cancela la espera', fakeAsync(() => {
      const f = crear();
      interno(f).alEscribir('r1');
      interno(f).alEnter(enter());
      expect(listar).toHaveBeenCalledTimes(1);
      expect(ids(f)).toEqual([1]);
      expect(interno(f).busqueda()).toBe('');
      expect(interno(f).resultados()).toEqual([]);
      // La espera cancelada no vuelve a consultar ni a repoblar la lista.
      tick(500);
      expect(listar).toHaveBeenCalledTimes(1);
      expect(interno(f).resultados()).toEqual([]);
    }));

    it('el código exacto no distingue mayúsculas ni espacios', fakeAsync(() => {
      const f = crear();
      interno(f).alEscribir('  p1 ');
      interno(f).alEnter(enter());
      expect(ids(f)).toEqual([2]);
    }));

    it('Enter con una respuesta lenta de una consulta anterior no agrega el producto viejo', fakeAsync(() => {
      const pendientes = new Map<string, Subject<{ items: Producto[] }>>();
      const f = crear({
        buscar: (q) => {
          const s = new Subject<{ items: Producto[] }>();
          pendientes.set(q, s);
          return s;
        },
      });
      // «pan» ya está consultando (lenta) cuando el lector escribe «r1» y pulsa Enter.
      interno(f).alEscribir('pan');
      tick(300);
      interno(f).alEscribir('r1');
      interno(f).alEnter(enter());
      // Llega tarde la respuesta de «pan»: se descartó junto con su consulta.
      pendientes.get('pan')!.next({ items: [PAN] });
      expect(ids(f)).toEqual([]);
      pendientes.get('r1')!.next({ items: [REFRESCO] });
      expect(ids(f)).toEqual([1]);
    }));

    it('doble Enter agrega una sola vez', fakeAsync(() => {
      const pendientes: Subject<{ items: Producto[] }>[] = [];
      const f = crear({
        buscar: () => {
          const s = new Subject<{ items: Producto[] }>();
          pendientes.push(s);
          return s;
        },
      });
      interno(f).alEscribir('r1');
      interno(f).alEnter(enter());
      interno(f).alEnter(enter());
      // La primera consulta se canceló al pulsar el segundo Enter.
      expect(pendientes.length).toBe(2);
      pendientes[0].next({ items: [REFRESCO] });
      expect(ids(f)).toEqual([]);
      pendientes[1].next({ items: [REFRESCO] });
      expect(interno(f).lineas().length).toBe(1);
      expect(interno(f).lineas()[0].cantidad).toBe('1');
      // Un tercer Enter con el campo ya vacío no hace nada.
      interno(f).alEnter(enter());
      expect(pendientes.length).toBe(2);
    }));

    it('un único resultado sin código exacto se agrega', fakeAsync(() => {
      const f = crear();
      interno(f).alEscribir('refr');
      interno(f).alEnter(enter());
      expect(ids(f)).toEqual([1]);
    }));

    it('con varios resultados y ningún código exacto no agrega: deja elegir', fakeAsync(() => {
      const f = crear();
      // «es» está en Refresco y en Queso.
      interno(f).alEscribir('es');
      interno(f).alEnter(enter());
      expect(ids(f)).toEqual([]);
      expect(interno(f).resultados().length).toBe(2);
    }));

    it('las flechas y Enter eligen un resultado de la lista', fakeAsync(() => {
      const f = crear();
      interno(f).alEscribir('es');
      tick(300);
      interno(f).moverActivo(enter(), 1);
      interno(f).moverActivo(enter(), 1);
      interno(f).alEnter(enter());
      // Refresco es el primero (índice 0) y Queso el segundo (índice 1).
      expect(ids(f)).toEqual([3]);
    }));

    it('un error de la búsqueda se avisa y el POS sigue funcionando', fakeAsync(() => {
      const f = crear({ buscar: () => throwError(() => new Error('x')) });
      interno(f).alEscribir('pan');
      tick(300);
      expect(aviso.errorApi).toHaveBeenCalled();
      expect(interno(f).resultados()).toEqual([]);
    }));
  });

  describe('carrito', () => {
    it('un producto repetido suma 1 a su cantidad y no duplica la fila, también en decimales', () => {
      const f = crear();
      interno(f).agregar(REFRESCO);
      interno(f).agregar(REFRESCO);
      interno(f).agregar(QUESO);
      interno(f).cambiarCantidad(3, '0.5');
      interno(f).agregar(QUESO);
      expect(
        interno(f)
          .lineas()
          .map((l) => [l.idProducto, l.cantidad]),
      ).toEqual([
        [1, '2'],
        [3, '1.5'],
      ]);
    });

    it('− y + ajustan la cantidad y − no baja de 1', () => {
      const f = crear();
      interno(f).agregar(PAN);
      interno(f).masUno(2);
      interno(f).masUno(2);
      expect(interno(f).lineas()[0].cantidad).toBe('3');
      interno(f).menosUno(2);
      interno(f).menosUno(2);
      interno(f).menosUno(2);
      expect(interno(f).lineas()[0].cantidad).toBe('1');
    });

    it('quitar una línea y vaciar con confirmación', async () => {
      const f = crear();
      interno(f).agregar(PAN);
      interno(f).agregar(REFRESCO);
      interno(f).quitar(2);
      expect(ids(f)).toEqual([1]);
      await interno(f).vaciar();
      expect(confirmar).toHaveBeenCalled();
      expect(ids(f)).toEqual([]);
    });

    it('si no confirma, no vacía', async () => {
      const f = crear();
      confirmar.and.resolveTo(false);
      interno(f).agregar(PAN);
      await interno(f).vaciar();
      expect(ids(f)).toEqual([2]);
    });

    it('un producto por «Unidad» exige cantidad entera; por kilo admite hasta 3 decimales', async () => {
      const f = crear();
      interno(f).agregar(PAN);
      interno(f).agregar(QUESO);
      interno(f).cambiarCantidad(2, '2.5');
      interno(f).cambiarCantidad(3, '0.1234');
      expect(interno(f).errores().get(2)).toContain('entero');
      expect(interno(f).errores().get(3)).toContain('3 decimales');
      await interno(f).cobrar();
      expect(crearVenta).not.toHaveBeenCalled();
      interno(f).cambiarCantidad(2, '3');
      interno(f).cambiarCantidad(3, '0.123');
      expect(interno(f).errores().size).toBe(0);
    });

    it('la cantidad debe ser mayor que 0 y no puede quedar vacía al cobrar', async () => {
      const f = crear();
      interno(f).agregar(PAN);
      interno(f).cambiarCantidad(2, '0');
      expect(interno(f).errores().get(2)).toContain('mayor que 0');
      interno(f).cambiarCantidad(2, '');
      expect(interno(f).errores().size).toBe(0);
      await interno(f).cobrar();
      f.detectChanges();
      expect(interno(f).errores().get(2)).toBe('Indique la cantidad.');
      expect(aviso.error).toHaveBeenCalled();
      expect(crearVenta).not.toHaveBeenCalled();
    });

    it('el total es exacto: 2 refrescos y 10 panes dan 40,00', () => {
      const f = crear();
      interno(f).agregar(REFRESCO);
      interno(f).cambiarCantidad(1, '2');
      interno(f).agregar(PAN);
      interno(f).cambiarCantidad(2, '10');
      f.detectChanges();
      expect(interno(f).total()).toBe('40.00');
      expect(el(f).querySelector('.pos-total')?.textContent).toContain(
        'Bs 40,00',
      );
    });

    it('el total redondea cada línea a medios hacia arriba: 0,125 kg × 8,50 = 1,06', () => {
      const f = crear();
      interno(f).agregar(QUESO);
      interno(f).cambiarCantidad(3, '0.125');
      expect(interno(f).total()).toBe('1.06');
    });

    it('avisa «Sin stock» y «Solo hay N» con ícono y texto, y no bloquea el cobro', async () => {
      const f = crear();
      interno(f).agregar(QUESO);
      interno(f).agregar(AGOTADO);
      f.detectChanges();
      const avisos = Array.from(
        el(f).querySelectorAll('.pos-lineas .pos-stock-aviso'),
      );
      expect(avisos.length).toBe(2);
      expect(avisos[0].textContent).toContain('Solo hay 0,200');
      expect(avisos[1].textContent).toContain('Sin stock');
      for (const a of avisos)
        expect(a.querySelector('mat-icon')).not.toBeNull();
      // No bloquea: el backend decide.
      await interno(f).cobrar();
      expect(crearVenta).toHaveBeenCalledTimes(1);
    });
  });

  describe('cobro', () => {
    it('en efectivo con «Recibido» muestra el vuelto; con QR no', () => {
      const f = crear();
      interno(f).agregar(REFRESCO);
      interno(f).cambiarCantidad(1, '8');
      interno(f).recibido.set('50');
      f.detectChanges();
      expect(interno(f).vueltoDe()).toEqual({ tipo: 'vuelto', monto: '10.00' });
      expect(el(f).querySelector('.pos-vuelto')?.textContent).toContain(
        'Bs 10,00',
      );
      interno(f).recibido.set('30');
      f.detectChanges();
      expect(el(f).querySelector('.pos-vuelto')?.textContent).toContain(
        'Falta',
      );
      expect(el(f).querySelector('.pos-vuelto mat-icon')).not.toBeNull();
      interno(f).medio.set('BANCO');
      f.detectChanges();
      expect(interno(f).vueltoDe()).toBeNull();
      expect(el(f).querySelector('.pos-recibido')).toBeNull();
    });

    it('cobra mandando solo producto y cantidad, la clave y el medio; luego va al comprobante', async () => {
      const f = crear();
      interno(f).agregar(REFRESCO);
      interno(f).cambiarCantidad(1, '2');
      interno(f).agregar(QUESO);
      interno(f).cambiarCantidad(3, '0,125');
      interno(f).medio.set('BANCO');
      await interno(f).cobrar();
      const datos = crearVenta.calls.mostRecent().args[0];
      expect(datos.claveEnvio).toMatch(UUID);
      expect(datos.medioPago).toBe('BANCO');
      expect(datos.lineas).toEqual([
        { idProducto: 1, cantidad: '2' },
        { idProducto: 3, cantidad: '0.125' },
      ]);
      expect('fecha' in datos).toBeFalse();
      expect(aviso.exito).toHaveBeenCalledWith('Venta 8 registrada.');
      expect(navegar).toHaveBeenCalledWith(['/pos/comprobante', 31]);
      expect(ids(f)).toEqual([]);
    });

    it('sin carrito no hay qué cobrar', async () => {
      const f = crear();
      expect(boton(f, 'Cobrar')?.disabled).toBeTrue();
      await interno(f).cobrar();
      expect(crearVenta).not.toHaveBeenCalled();
    });

    it('«Cobrar» se deshabilita mientras envía y un segundo clic no repite la venta', async () => {
      const respuesta = new Subject<ResultadoVentaPos>();
      const f = crear({ respuesta });
      interno(f).agregar(PAN);
      const primero = interno(f).cobrar();
      void interno(f).cobrar();
      f.detectChanges();
      expect(crearVenta).toHaveBeenCalledTimes(1);
      expect(boton(f, 'Cobrando')?.disabled).toBeTrue();
      respuesta.next(NUEVA);
      respuesta.complete();
      await primero;
      expect(navegar).toHaveBeenCalledTimes(1);
    });

    it('sin pos.crear no hay búsqueda ni cobro y lo explica', () => {
      const f = crear({ puedeCrear: false });
      expect(el(f).textContent).toContain('no registrar ventas');
      expect(boton(f, 'Cobrar')).toBeUndefined();
      expect(el(f).querySelector('input')).toBeNull();
    });

    it('sin productos.ver no busca, no pide nada y lo explica', fakeAsync(() => {
      const f = crear({ puedeBuscar: false });
      f.detectChanges();
      expect(el(f).textContent).toContain('no puede buscar productos');
      expect(el(f).querySelector('input[type="search"]')).toBeNull();
      interno(f).alEscribir('pan');
      tick(300);
      expect(listar).not.toHaveBeenCalled();
    }));
  });

  describe('salir con el carrito lleno', () => {
    it('el guard y el aviso del navegador solo se activan con productos', () => {
      const f = crear();
      expect(f.componentInstance.haySinEnviar()).toBeFalse();
      const vacio = cierre();
      interno(f).alCerrarPestana(vacio.evento);
      expect(vacio.preventDefault).not.toHaveBeenCalled();
      interno(f).agregar(PAN);
      expect(f.componentInstance.haySinEnviar()).toBeTrue();
      const lleno = cierre();
      interno(f).alCerrarPestana(lleno.evento);
      expect(lleno.preventDefault).toHaveBeenCalled();
      expect(lleno.evento.returnValue).toBe('');
    });

    it('después de una venta guardada y con el carrito vacío ya no avisa', async () => {
      const f = crear();
      interno(f).agregar(PAN);
      await interno(f).cobrar();
      expect(f.componentInstance.haySinEnviar()).toBeFalse();
      const despues = cierre();
      interno(f).alCerrarPestana(despues.evento);
      expect(despues.preventDefault).not.toHaveBeenCalled();
    });
  });

  describe('claveEnvio y reenvío', () => {
    it('la clave cambia en cada venta guardada', async () => {
      const f = crear();
      interno(f).agregar(PAN);
      await interno(f).cobrar();
      const primera = crearVenta.calls.mostRecent().args[0].claveEnvio;
      interno(f).agregar(PAN);
      await interno(f).cobrar();
      const segunda = crearVenta.calls.mostRecent().args[0].claveEnvio;
      expect(primera).toMatch(UUID);
      expect(segunda).toMatch(UUID);
      expect(segunda).not.toBe(primera);
    });

    it('un 200 es una venta ya guardada: va al comprobante con el aviso correspondiente', async () => {
      const f = crear({
        respuesta: of({ comprobante: COMPROBANTE, repetida: true }),
      });
      interno(f).agregar(PAN);
      await interno(f).cobrar();
      expect(aviso.exito).toHaveBeenCalledWith(
        'Esta venta ya estaba registrada con el número 8.',
      );
      expect(navegar).toHaveBeenCalledWith(['/pos/comprobante', 31]);
    });

    it('sin respuesta el carrito queda de solo lectura y avisa que no se sabe si se cobró', async () => {
      const f = crear({ respuesta: sinRespuesta() });
      interno(f).agregar(PAN);
      await interno(f).cobrar();
      f.detectChanges();
      expect(aviso.error).toHaveBeenCalledWith(
        'No sabemos si se cobró: vuelva a enviarla; si ya estaba, verá la venta guardada.',
      );
      expect(aviso.errorApi).not.toHaveBeenCalled();
      expect(interno(f).bloqueado()).toBeTrue();
      expect(boton(f, 'Reenviar')).toBeDefined();
      expect(boton(f, 'Cobrar')?.disabled).toBeTrue();
      expect(
        (el(f).querySelector('input[inputmode="decimal"]') as HTMLInputElement)
          .disabled,
      ).toBeTrue();
      expect(navegar).not.toHaveBeenCalled();
      // Bloqueado, ni cobrar ni agregar hacen nada.
      await interno(f).cobrar();
      interno(f).agregar(REFRESCO);
      expect(crearVenta).toHaveBeenCalledTimes(1);
      expect(ids(f)).toEqual([2]);
    });

    it('«Reenviar» manda el mismo cuerpo con la misma clave', async () => {
      const f = crear({ respuesta: sinRespuesta() });
      interno(f).agregar(PAN);
      await interno(f).cobrar();
      const primero = crearVenta.calls.mostRecent().args[0];
      crearVenta.and.returnValue(of(NUEVA));
      await interno(f).reenviar();
      const segundo = crearVenta.calls.mostRecent().args[0];
      expect(crearVenta).toHaveBeenCalledTimes(2);
      expect(segundo).toEqual(primero);
      expect(segundo.claveEnvio).toBe(primero.claveEnvio);
      expect(navegar).toHaveBeenCalledWith(['/pos/comprobante', 31]);
    });

    it('el reenvío con 200 después del corte va al comprobante de la venta guardada', async () => {
      const f = crear({ respuesta: sinRespuesta() });
      interno(f).agregar(PAN);
      await interno(f).cobrar();
      crearVenta.and.returnValue(
        of({ comprobante: COMPROBANTE, repetida: true }),
      );
      await interno(f).reenviar();
      expect(aviso.exito).toHaveBeenCalledWith(
        'Esta venta ya estaba registrada con el número 8.',
      );
      expect(f.componentInstance.haySinEnviar()).toBeFalse();
    });

    it('si el reenvío da 400, el carrito vuelve a ser editable y conserva la clave', async () => {
      const f = crear({ respuesta: sinRespuesta() });
      interno(f).agregar(PAN);
      await interno(f).cobrar();
      const clave = crearVenta.calls.mostRecent().args[0].claveEnvio;
      crearVenta.and.returnValue(error400('El producto está desactivado.'));
      await interno(f).reenviar();
      f.detectChanges();
      expect(interno(f).bloqueado()).toBeFalse();
      expect(boton(f, 'Cobrar')?.disabled).toBeFalse();
      expect(boton(f, 'Reenviar')).toBeUndefined();
      interno(f).cambiarCantidad(2, '4');
      crearVenta.and.returnValue(of(NUEVA));
      await interno(f).cobrar();
      const ultimo = crearVenta.calls.mostRecent().args[0];
      expect(ultimo.claveEnvio).toBe(clave);
      expect(ultimo.lineas[0].cantidad).toBe('4');
    });
  });

  describe('errores del backend', () => {
    const STOCK = 'No hay stock suficiente de «Pan»: hay 2 y se piden 3.';

    it('el 400 que nombra un producto marca esa línea y conserva todo el carrito', async () => {
      const f = crear({ respuesta: error400(STOCK) });
      interno(f).agregar(PAN);
      interno(f).cambiarCantidad(2, '3');
      interno(f).agregar(REFRESCO);
      await interno(f).cobrar();
      f.detectChanges();
      const [pan, refresco] = interno(f).lineas();
      expect(aviso.errorApi).toHaveBeenCalled();
      expect(pan.error).toBe(STOCK);
      expect(refresco.error).toBeNull();
      expect(pan.cantidad).toBe('3');
      expect(el(f).querySelectorAll('.pos-linea-error').length).toBe(1);
      expect(el(f).textContent).toContain(STOCK);
      expect(navegar).not.toHaveBeenCalled();
      expect(f.componentInstance.haySinEnviar()).toBeTrue();
      expect(interno(f).bloqueado()).toBeFalse();
    });

    it('un 400 que no nombra productos solo va en el aviso', async () => {
      const f = crear({
        respuesta: error400('El mes de la fecha está cerrado.'),
      });
      interno(f).agregar(PAN);
      await interno(f).cobrar();
      expect(aviso.errorApi).toHaveBeenCalled();
      expect(
        interno(f)
          .lineas()
          .every((l) => l.error === null),
      ).toBeTrue();
    });

    it('al corregir la cantidad de una línea marcada se quita su marca', async () => {
      const f = crear({ respuesta: error400(STOCK) });
      interno(f).agregar(PAN);
      await interno(f).cobrar();
      interno(f).cambiarCantidad(2, '1');
      expect(interno(f).lineas()[0].error).toBeNull();
    });
  });
});

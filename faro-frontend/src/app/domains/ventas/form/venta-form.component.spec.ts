import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import localeEs from '@angular/common/locales/es';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { es } from 'date-fns/locale';
import { of, Subject, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { BuscadorProductoComponent } from '@shared/components/buscador-producto/buscador-producto.component';
import { hoyEnNegocio } from '@shared/utils/fecha-negocio.util';
import { Producto } from '../../catalogo/models/producto.model';
import { ProductoService } from '../../catalogo/services/producto.service';
import { UsuarioService } from '../../usuario/services/usuario.service';
import { ResultadoVenta, Venta } from '../models/venta.model';
import { VentaService } from '../services/venta.service';
import { MAX_LINEAS_VENTA } from '../utils/venta.util';
import { VentaFormComponent } from './venta-form.component';

const LINEA = { idLinea: 1, nombre: 'Varios', activa: true };
const LECHE: Producto = {
  idProducto: 7,
  codigo: 'L1',
  nombre: 'Leche',
  unidad: 'LITRO',
  precioVenta: '8.50',
  stockMinimo: '2.000',
  activo: true,
  linea: LINEA,
  stock: '12.500',
};
const PAN: Producto = {
  ...LECHE,
  idProducto: 8,
  codigo: 'P1',
  nombre: 'Pan',
  unidad: 'UNIDAD',
  stock: '3.000',
};
const AGOTADO: Producto = {
  ...LECHE,
  idProducto: 9,
  codigo: 'A1',
  nombre: 'Galleta',
  unidad: 'UNIDAD',
  stock: '0.000',
};
const VENTA = { idVenta: 21, numero: 5 } as Venta;
const NUEVA: ResultadoVenta = { venta: VENTA, repetida: false };
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

interface Linea {
  clave: number;
  producto: Producto | null;
  cantidad: string;
  importe: string;
  error: string | null;
  control: { disabled: boolean };
}
interface Interno {
  form: VentaFormComponent['form'];
  claveEnvio: string;
  lineas(): Linea[];
  bloqueado(): boolean;
  totalCobrado(): string;
  esPasada(): boolean;
  agregarLinea(): void;
  quitarLinea(clave: number): void;
  elegirProducto(clave: number, p: Producto | null): void;
  escribirCantidad(clave: number, v: string): void;
  escribirImporte(clave: number, v: string): void;
  alElegirFecha(f: Date | null): void;
  registrar(): Promise<void>;
  reenviar(): Promise<void>;
}

describe('VentaFormComponent', () => {
  beforeAll(() => registerLocaleData(localeEs));

  let crearVenta: jasmine.Spy;
  let usuarios: jasmine.Spy;
  let navegar: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  function crear(opts: { verUsuarios?: boolean; respuesta?: unknown } = {}) {
    const { verUsuarios = true } = opts;
    crearVenta = jasmine
      .createSpy('crearResumida')
      .and.returnValue(opts.respuesta ?? of(NUEVA));
    usuarios = jasmine.createSpy('listar').and.returnValue(
      of([
        {
          idUsuario: 2,
          usuario: 'rosa@tienda.com',
          nombre: 'Rosa Quispe',
          activo: true,
        },
      ]),
    );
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
        { provide: VentaService, useValue: { crearResumida: crearVenta } },
        { provide: UsuarioService, useValue: { listar: usuarios } },
        {
          provide: ProductoService,
          useValue: { listar: () => of({ items: [] }) },
        },
        { provide: SessionService, useValue: { puedeVer: () => verUsuarios } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(VentaFormComponent);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const interno = (f: ComponentFixture<unknown>) =>
    f.componentInstance as unknown as Interno;
  function llenar(
    f: ComponentFixture<unknown>,
    producto: Producto,
    cantidad: string,
    importe: string,
    indice = 0,
  ) {
    const c = interno(f);
    while (c.lineas().length <= indice) c.agregarLinea();
    const clave = c.lineas()[indice].clave;
    c.elegirProducto(clave, producto);
    c.escribirCantidad(clave, cantidad);
    c.escribirImporte(clave, importe);
  }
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

  describe('registro', () => {
    it('arranca con la fecha de hoy en La Paz, efectivo, una línea y el total en cero', () => {
      const f = crear();
      const v = interno(f).form.getRawValue();
      const hoy = v.fecha!;
      expect(
        `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`,
      ).toBe(hoyEnNegocio());
      expect(v.medioPago).toBe('EFECTIVO');
      expect(v.idUsuario).toBeNull();
      expect(interno(f).lineas().length).toBe(1);
      expect(el(f).textContent).toContain('1 de 200 líneas');
      expect(el(f).textContent).toContain('Bs 0,00');
      expect(el(f).textContent).toContain('no puede ser posterior a hoy');
    });

    it('registra a nombre de quien vende: manda la clave, sin vendedor, y va al detalle con el aviso', async () => {
      const f = crear();
      llenar(f, LECHE, '2,5', '20,5');
      await interno(f).registrar();
      const datos = crearVenta.calls.mostRecent().args[0];
      expect(datos.fecha).toBe(hoyEnNegocio());
      expect(datos.medioPago).toBe('EFECTIVO');
      expect(datos.claveEnvio).toMatch(UUID);
      expect(datos.claveEnvio).toBe(interno(f).claveEnvio);
      expect('idUsuario' in datos).toBeFalse();
      expect(datos.lineas).toEqual([
        { idProducto: 7, cantidad: '2.5', importe: '20.5' },
      ]);
      expect(aviso.exito).toHaveBeenCalledWith('Venta 5 registrada.');
      expect(navegar).toHaveBeenCalledWith(['/ventas', 21]);
    });

    it('con vendedor elegido, QR y otra fecha lo manda todo', async () => {
      const f = crear();
      interno(f).form.patchValue({
        idUsuario: 2,
        medioPago: 'BANCO',
        fecha: new Date(2026, 10, 20),
      });
      llenar(f, LECHE, '10', '100');
      await interno(f).registrar();
      expect(crearVenta.calls.mostRecent().args[0]).toEqual(
        jasmine.objectContaining({
          fecha: '2026-11-20',
          idUsuario: 2,
          medioPago: 'BANCO',
        }),
      );
    });

    it('el total cobrado se suma en vivo y exacto', () => {
      const f = crear();
      llenar(f, LECHE, '1', '0,10');
      llenar(f, PAN, '2', '0,20', 1);
      f.detectChanges();
      expect(interno(f).totalCobrado()).toBe('0.30');
      expect(el(f).textContent).toContain('Bs 0,30');
    });

    it('exige producto, cantidad e importe y no envía', async () => {
      const f = crear();
      await interno(f).registrar();
      f.detectChanges();
      expect(crearVenta).not.toHaveBeenCalled();
      expect(el(f).textContent).toContain('Elija un producto.');
      expect(el(f).textContent).toContain('Indique la cantidad.');
      expect(el(f).textContent).toContain('Indique el importe cobrado.');
      expect(aviso.error).toHaveBeenCalled();
    });

    it('un producto por «Unidad» exige cantidad entera; por litro admite 3 decimales y no más', async () => {
      const f = crear();
      llenar(f, PAN, '2.5', '10');
      await interno(f).registrar();
      f.detectChanges();
      expect(el(f).textContent).toContain('debe ser un número entero');
      llenar(f, LECHE, '1.2345', '10');
      await interno(f).registrar();
      f.detectChanges();
      expect(el(f).textContent).toContain('hasta 3 decimales');
      expect(crearVenta).not.toHaveBeenCalled();
    });

    it('el importe lleva hasta 2 decimales y la cantidad debe ser mayor que 0', async () => {
      const f = crear();
      llenar(f, LECHE, '0', '10.123');
      await interno(f).registrar();
      f.detectChanges();
      expect(el(f).textContent).toContain('Debe ser mayor que 0.');
      expect(el(f).textContent).toContain('hasta 2 decimales');
      expect(crearVenta).not.toHaveBeenCalled();
    });

    it('un producto va una sola vez: el buscador de cada línea excluye los ya agregados', () => {
      const f = crear();
      interno(f).agregarLinea();
      interno(f).elegirProducto(interno(f).lineas()[0].clave, LECHE);
      f.detectChanges();
      const buscadores = f.debugElement
        .queryAll(By.directive(BuscadorProductoComponent))
        .map((d) => d.componentInstance as BuscadorProductoComponent);
      expect(buscadores.length).toBe(2);
      for (const b of buscadores) expect(b.excluir()).toEqual([7]);
    });

    it('al tope de 200 líneas no deja agregar más', () => {
      const f = crear();
      for (let i = 0; i < MAX_LINEAS_VENTA; i++) interno(f).agregarLinea();
      expect(interno(f).lineas().length).toBe(MAX_LINEAS_VENTA);
      f.detectChanges();
      expect(el(f).textContent).toContain('200 de 200 líneas');
      expect(boton(f, 'Agregar línea')?.disabled).toBeTrue();
    });

    it('quitar la última línea deja una vacía', () => {
      const f = crear();
      interno(f).quitarLinea(interno(f).lineas()[0].clave);
      expect(interno(f).lineas().length).toBe(1);
    });
  });

  describe('vendedor', () => {
    it('con usuarios.ver pide los activos y muestra el campo', () => {
      const f = crear();
      expect(usuarios).toHaveBeenCalledWith('ACTIVOS');
      expect(el(f).querySelector('.venta-vendedor')).not.toBeNull();
    });

    it('sin usuarios.ver no aparece el campo, no se pide nada y la venta va a nombre de quien registra', async () => {
      const f = crear({ verUsuarios: false });
      expect(usuarios).not.toHaveBeenCalled();
      expect(el(f).querySelector('.venta-vendedor')).toBeNull();
      expect(aviso.errorApi).not.toHaveBeenCalled();
      llenar(f, LECHE, '1', '5');
      await interno(f).registrar();
      expect('idUsuario' in crearVenta.calls.mostRecent().args[0]).toBeFalse();
    });
  });

  describe('stock', () => {
    it('avisa «Sin stock» y «Solo hay N» con ícono y texto, y no bloquea el registro', async () => {
      const f = crear();
      llenar(f, AGOTADO, '1', '5');
      llenar(f, PAN, '5', '15', 1);
      f.detectChanges();
      const avisos = Array.from(el(f).querySelectorAll('.venta-stock-aviso'));
      expect(avisos.length).toBe(2);
      expect(avisos[0].textContent).toContain('Sin stock');
      expect(avisos[1].textContent).toContain('Solo hay 3');
      for (const a of avisos) {
        expect(a.querySelector('mat-icon')).not.toBeNull();
      }
      // No bloquea: el backend decide.
      await interno(f).registrar();
      expect(crearVenta).toHaveBeenCalledTimes(1);
    });

    it('una venta de un día pasado avisa que el stock que se ve es el de hoy', () => {
      const f = crear();
      f.detectChanges();
      expect(interno(f).esPasada()).toBeFalse();
      expect(el(f).textContent).not.toContain('el de hoy');
      interno(f).alElegirFecha(new Date(2026, 10, 1));
      f.detectChanges();
      expect(interno(f).esPasada()).toBeTrue();
      expect(el(f).textContent).toContain(
        'El stock que se ve es el de hoy, no el de la fecha de la venta.',
      );
    });
  });

  describe('guard de cambios sin enviar', () => {
    it('no pregunta si no se escribió nada y sí después de escribir', () => {
      const f = crear();
      expect(f.componentInstance.haySinEnviar()).toBeFalse();
      interno(f).escribirImporte(interno(f).lineas()[0].clave, '5');
      expect(f.componentInstance.haySinEnviar()).toBeTrue();
    });

    it('tampoco pregunta después de registrar', async () => {
      const f = crear();
      llenar(f, LECHE, '1', '5');
      await interno(f).registrar();
      expect(f.componentInstance.haySinEnviar()).toBeFalse();
    });
  });

  describe('claveEnvio y reenvío', () => {
    it('un formulario nuevo trae otra clave', () => {
      const a = crear().componentInstance as unknown as Interno;
      const claveA = a.claveEnvio;
      TestBed.resetTestingModule();
      const b = crear().componentInstance as unknown as Interno;
      expect(claveA).toMatch(UUID);
      expect(b.claveEnvio).toMatch(UUID);
      expect(b.claveEnvio).not.toBe(claveA);
    });

    it('un 200 es una venta ya guardada: va al detalle con el aviso correspondiente', async () => {
      const f = crear({ respuesta: of({ venta: VENTA, repetida: true }) });
      llenar(f, LECHE, '1', '5');
      await interno(f).registrar();
      expect(aviso.exito).toHaveBeenCalledWith(
        'Esta venta ya estaba registrada con el número 5.',
      );
      expect(navegar).toHaveBeenCalledWith(['/ventas', 21]);
    });

    it('sin respuesta el formulario queda de solo lectura y avisa que no se sabe si se registró', async () => {
      const f = crear({ respuesta: sinRespuesta() });
      llenar(f, LECHE, '2', '10');
      await interno(f).registrar();
      f.detectChanges();
      expect(aviso.error).toHaveBeenCalledWith(
        'No sabemos si se registró: vuelva a enviarla; si ya estaba, verá la venta guardada.',
      );
      expect(aviso.errorApi).not.toHaveBeenCalled();
      expect(interno(f).bloqueado()).toBeTrue();
      expect(interno(f).form.disabled).toBeTrue();
      expect(interno(f).lineas()[0].control.disabled).toBeTrue();
      expect(boton(f, 'Reenviar')).toBeDefined();
      expect(boton(f, 'Registrar')?.disabled).toBeTrue();
      expect(boton(f, 'Agregar línea')?.disabled).toBeTrue();
      expect(
        (el(f).querySelector('input[inputmode="decimal"]') as HTMLInputElement)
          .disabled,
      ).toBeTrue();
      expect(navegar).not.toHaveBeenCalled();
      // Bloqueado, ni «Registrar» ni agregar líneas hacen nada.
      await interno(f).registrar();
      interno(f).agregarLinea();
      expect(crearVenta).toHaveBeenCalledTimes(1);
      expect(interno(f).lineas().length).toBe(1);
    });

    it('«Reenviar» manda el mismo cuerpo con la misma clave', async () => {
      const f = crear({ respuesta: sinRespuesta() });
      llenar(f, LECHE, '2', '10');
      await interno(f).registrar();
      const primero = crearVenta.calls.mostRecent().args[0];
      crearVenta.and.returnValue(of(NUEVA));
      await interno(f).reenviar();
      const segundo = crearVenta.calls.mostRecent().args[0];
      expect(crearVenta).toHaveBeenCalledTimes(2);
      expect(segundo).toEqual(primero);
      expect(segundo.claveEnvio).toBe(primero.claveEnvio);
      expect(navegar).toHaveBeenCalledWith(['/ventas', 21]);
    });

    it('el reenvío con 200 después del corte va al detalle de la venta guardada', async () => {
      const f = crear({ respuesta: sinRespuesta() });
      llenar(f, LECHE, '2', '10');
      await interno(f).registrar();
      crearVenta.and.returnValue(of({ venta: VENTA, repetida: true }));
      await interno(f).reenviar();
      expect(aviso.exito).toHaveBeenCalledWith(
        'Esta venta ya estaba registrada con el número 5.',
      );
      expect(navegar).toHaveBeenCalledWith(['/ventas', 21]);
      expect(f.componentInstance.haySinEnviar()).toBeFalse();
    });

    it('si el reenvío da 400, el formulario vuelve a ser editable y conserva la clave', async () => {
      const f = crear({ respuesta: sinRespuesta() });
      llenar(f, LECHE, '2', '10');
      await interno(f).registrar();
      const clave = crearVenta.calls.mostRecent().args[0].claveEnvio;
      crearVenta.and.returnValue(error400('El mes de la fecha está cerrado.'));
      await interno(f).reenviar();
      f.detectChanges();
      expect(interno(f).bloqueado()).toBeFalse();
      expect(interno(f).form.enabled).toBeTrue();
      expect(interno(f).lineas()[0].control.disabled).toBeFalse();
      expect(boton(f, 'Registrar')?.disabled).toBeFalse();
      expect(aviso.errorApi).toHaveBeenCalled();
      // Corrige y reenvía: misma clave.
      interno(f).escribirImporte(interno(f).lineas()[0].clave, '11');
      crearVenta.and.returnValue(of(NUEVA));
      await interno(f).registrar();
      const ultimo = crearVenta.calls.mostRecent().args[0];
      expect(ultimo.claveEnvio).toBe(clave);
      expect(ultimo.lineas[0].importe).toBe('11');
    });

    it('un 400 de validación deja el formulario editable, sin bloqueo, con la misma clave', async () => {
      const f = crear({
        respuesta: error400('El mes de la fecha está cerrado.'),
      });
      llenar(f, LECHE, '2', '10');
      await interno(f).registrar();
      expect(interno(f).bloqueado()).toBeFalse();
      expect(interno(f).form.enabled).toBeTrue();
      expect(boton(f, 'Reenviar')).toBeUndefined();
      const clave = crearVenta.calls.mostRecent().args[0].claveEnvio;
      crearVenta.and.returnValue(of(NUEVA));
      await interno(f).registrar();
      expect(crearVenta.calls.mostRecent().args[0].claveEnvio).toBe(clave);
      expect(navegar).toHaveBeenCalledTimes(1);
    });

    it('«Registrar» se deshabilita mientras envía y un segundo clic no repite la venta', async () => {
      const respuesta = new Subject<ResultadoVenta>();
      const f = crear({ respuesta });
      llenar(f, LECHE, '2', '10');
      const primero = interno(f).registrar();
      void interno(f).registrar();
      f.detectChanges();
      expect(crearVenta).toHaveBeenCalledTimes(1);
      expect(boton(f, 'Registrando')?.disabled).toBeTrue();
      respuesta.next(NUEVA);
      respuesta.complete();
      await primero;
      expect(navegar).toHaveBeenCalledTimes(1);
    });
  });

  describe('errores del backend', () => {
    const STOCK = 'No hay stock suficiente de «Leche»: hay 2 y se piden 3.';

    it('el 400 que nombra un producto marca esa línea y conserva todas las demás', async () => {
      const f = crear({ respuesta: error400(STOCK) });
      llenar(f, LECHE, '3', '10');
      llenar(f, PAN, '2', '6', 1);
      await interno(f).registrar();
      f.detectChanges();
      const [leche, pan] = interno(f).lineas();
      expect(aviso.errorApi).toHaveBeenCalled();
      expect(leche.error).toBe(STOCK);
      expect(pan.error).toBeNull();
      expect(pan.cantidad).toBe('2');
      expect(pan.importe).toBe('6');
      expect(el(f).querySelectorAll('.venta-linea-error').length).toBe(1);
      expect(el(f).textContent).toContain(STOCK);
      expect(navegar).not.toHaveBeenCalled();
      expect(f.componentInstance.haySinEnviar()).toBeTrue();
    });

    it('un 400 que no nombra productos (la regla de orden) solo va en el aviso', async () => {
      const f = crear({
        respuesta: error400(
          'La fecha no puede ser anterior al último movimiento de un producto.',
        ),
      });
      llenar(f, LECHE, '2', '10');
      await interno(f).registrar();
      expect(aviso.errorApi).toHaveBeenCalled();
      expect(
        interno(f)
          .lineas()
          .every((l) => l.error === null),
      ).toBeTrue();
    });

    it('al corregir una línea marcada se quita su marca', async () => {
      const f = crear({ respuesta: error400(STOCK) });
      llenar(f, LECHE, '3', '10');
      await interno(f).registrar();
      interno(f).escribirCantidad(interno(f).lineas()[0].clave, '2');
      expect(interno(f).lineas()[0].error).toBeNull();
    });
  });
});

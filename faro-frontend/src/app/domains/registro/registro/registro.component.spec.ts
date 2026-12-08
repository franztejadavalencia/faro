import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatStepper } from '@angular/material/stepper';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { respuestaSesion } from '../../../../testing/sesion-prueba';
import { AuthService } from '@services/auth/auth.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { RegimenTributario } from '../../negocio/models/regimen.model';
import { RegimenService } from '../../negocio/services/regimen.service';
import { RegistroService } from '../services/registro.service';
import {
  AVISO_CUENTA_CREADA,
  AVISO_LIMITE_REGISTRO,
  AVISO_NEGOCIO_LISTO,
  RegistroComponent,
} from './registro.component';

const REGIMENES: RegimenTributario[] = [
  {
    codigo: 'GENERAL',
    nombre: 'Régimen General',
    factura: true,
    tasaIva: '0.1300',
    tasaIt: '0.0300',
  },
  {
    codigo: 'SIMPLIFICADO',
    nombre: 'Régimen Simplificado',
    factura: false,
    tasaIva: '0.0000',
    tasaIt: '0.0000',
  },
];

interface Interno {
  formNegocio: RegistroComponent['formNegocio'];
  formInicio: RegistroComponent['formInicio'];
  formCuenta: RegistroComponent['formCuenta'];
  meses: { valor: string }[];
  crear(): Promise<void>;
}

describe('RegistroComponent', () => {
  let registrar: jasmine.Spy;
  let login: jasmine.Spy;
  let cerrarSesion: jasmine.Spy;
  let navigateByUrl: jasmine.Spy;
  let navigate: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  async function crear() {
    registrar = jasmine
      .createSpy('registrar')
      .and.returnValue(of({ idNegocio: 1, usuario: 'ana@correo.com' }));
    login = jasmine.createSpy('login').and.returnValue(of(respuestaSesion()));
    cerrarSesion = jasmine.createSpy('cerrarSesion');
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
      'advertencia',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        provideRouter([]),
        { provide: RegistroService, useValue: { registrar } },
        {
          provide: RegimenService,
          useValue: { catalogo: () => of(REGIMENES) },
        },
        { provide: AuthService, useValue: { login, cerrarSesion } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const router = TestBed.inject(Router);
    navigateByUrl = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    navigate = spyOn(router, 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(RegistroComponent);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return { f, c: f.componentInstance as unknown as Interno };
  }
  const el = (f: { nativeElement: unknown }) => f.nativeElement as HTMLElement;

  function llenar(
    c: Interno,
    extra: { nit?: string; paterno?: string; correo?: string } = {},
  ) {
    c.formNegocio.patchValue({
      nombre: '  Tienda Ana ',
      nit: extra.nit ?? '',
      metodoValuacion: 'PPP',
      regimen: 'GENERAL',
    });
    c.formCuenta.patchValue({
      nombre: ' Ana ',
      paterno: extra.paterno ?? '',
      correo: extra.correo ?? ' Ana@Correo.COM ',
      clave: 'una-clave-larga',
      confirmacion: 'una-clave-larga',
    });
  }

  it('lista los regímenes del catálogo con sus tasas, tomadas del sistema', async () => {
    const { f } = await crear();
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('Régimen General');
    expect(texto).toContain('IVA 13,00 %');
    expect(texto).toContain('IT 3,00 %');
    expect(texto).toContain('Sin factura');
  });

  it('el mes de inicio ofrece 13 meses y el actual es el de por defecto', async () => {
    const { c } = await crear();
    expect(c.meses.length).toBe(13);
    expect(c.formInicio.controls.fechaInicio.value).toBe(c.meses[0].valor);
  });

  it('avisa que la valuación y el mes de inicio no se pueden cambiar', async () => {
    const { f } = await crear();
    expect(el(f).textContent).toContain('No se puede cambiar después');
  });

  it('el paso lineal no avanza con el primer paso incompleto', async () => {
    const { f } = await crear();
    const stepper = f.debugElement.query(By.directive(MatStepper))
      .componentInstance as MatStepper;
    (
      el(f).querySelector('button[matStepperNext]') as HTMLButtonElement
    ).click();
    f.detectChanges();
    expect(stepper.selectedIndex).toBe(0);
  });

  it('la contraseña pide 8 caracteres, 72 bytes y confirmación', async () => {
    const { c } = await crear();
    llenar(c);
    c.formCuenta.patchValue({ clave: 'corta', confirmacion: 'corta' });
    expect(c.formCuenta.controls.clave.hasError('clave')).toBeTrue();
    c.formCuenta.patchValue({
      clave: 'ñ'.repeat(37),
      confirmacion: 'ñ'.repeat(37),
    });
    expect(c.formCuenta.controls.clave.hasError('clave')).toBeTrue();
    c.formCuenta.patchValue({
      clave: 'una-clave-larga',
      confirmacion: 'otra-distinta',
    });
    expect(c.formCuenta.hasError('clavesNoCoinciden')).toBeTrue();
  });

  it('un formulario incompleto no llama a la API', async () => {
    const { c } = await crear();
    await c.crear();
    expect(registrar).not.toHaveBeenCalled();
    expect(aviso.error).toHaveBeenCalled();
  });

  it('envía el cuerpo limpio: recorta, omite lo vacío y pasa el correo a minúsculas', async () => {
    const { c } = await crear();
    llenar(c);
    await c.crear();
    expect(registrar).toHaveBeenCalledOnceWith({
      negocio: {
        nombre: 'Tienda Ana',
        metodoValuacion: 'PPP',
        regimen: 'GENERAL',
        fechaInicio: c.meses[0].valor,
      },
      dueno: {
        nombre: 'Ana',
        correo: 'ana@correo.com',
        clave: 'una-clave-larga',
      },
    });
  });

  it('con NIT y apellido los manda', async () => {
    const { c } = await crear();
    llenar(c, { nit: '1234567', paterno: 'Pérez' });
    await c.crear();
    const cuerpo = registrar.calls.mostRecent().args[0];
    expect(cuerpo.negocio.nit).toBe('1234567');
    expect(cuerpo.dueno.paterno).toBe('Pérez');
  });

  it('un NIT con letras no es válido', async () => {
    const { c } = await crear();
    c.formNegocio.patchValue({ nit: '12AB5' });
    expect(c.formNegocio.controls.nit.hasError('pattern')).toBeTrue();
  });

  it('flujo feliz: registra, abre la sesión con las mismas credenciales y va al inicio', async () => {
    const { c } = await crear();
    llenar(c);
    await c.crear();
    expect(login).toHaveBeenCalledOnceWith('ana@correo.com', 'una-clave-larga');
    expect(navigateByUrl).toHaveBeenCalledOnceWith('/');
    expect(aviso.exito).toHaveBeenCalledOnceWith(AVISO_NEGOCIO_LISTO);
    // La clave se descarta.
    expect(c.formCuenta.controls.clave.value).toBe('');
    expect(c.formCuenta.controls.confirmacion.value).toBe('');
  });

  it('si el login automático falla, no reintenta el registro y lleva a /login con el correo (A1)', async () => {
    const { c } = await crear();
    login.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 429 })),
    );
    llenar(c);
    await c.crear();
    expect(registrar).toHaveBeenCalledTimes(1);
    expect(aviso.advertencia).toHaveBeenCalledOnceWith(AVISO_CUENTA_CREADA);
    expect(navigate).toHaveBeenCalledOnceWith(['/login'], {
      queryParams: { usuario: 'ana@correo.com' },
    });
    expect(JSON.stringify(navigate.calls.allArgs())).not.toContain(
      'una-clave-larga',
    );
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('una respuesta de login sin sesión descarta el estado y también va a /login', async () => {
    const { c } = await crear();
    login.and.returnValue(of({ estado: 'CONFIGURAR_2FA', tokenTemporal: 'x' }));
    llenar(c);
    await c.crear();
    expect(cerrarSesion).toHaveBeenCalledTimes(1);
    expect(registrar).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalled();
  });

  it('el 409 genérico se muestra tal cual y no intenta entrar', async () => {
    const { c } = await crear();
    const error = new HttpErrorResponse({ status: 409 });
    registrar.and.returnValue(throwError(() => error));
    llenar(c);
    await c.crear();
    expect(aviso.errorApi).toHaveBeenCalledOnceWith(
      error,
      'No se pudo crear la cuenta',
    );
    expect(login).not.toHaveBeenCalled();
  });

  it('un 429 explica el límite de intentos', async () => {
    const { c } = await crear();
    registrar.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 429 })),
    );
    llenar(c);
    await c.crear();
    expect(aviso.error).toHaveBeenCalledOnceWith(
      AVISO_LIMITE_REGISTRO,
      'No se pudo crear la cuenta',
    );
    expect(login).not.toHaveBeenCalled();
  });

  it('mientras envía no se manda un segundo registro', async () => {
    const { c } = await crear();
    const respuesta = new Subject<{ idNegocio: number; usuario: string }>();
    registrar.and.returnValue(respuesta);
    llenar(c);
    const primero = c.crear();
    await c.crear();
    expect(registrar).toHaveBeenCalledTimes(1);
    respuesta.next({ idNegocio: 1, usuario: 'ana@correo.com' });
    respuesta.complete();
    await primero;
  });

  it('la clave no queda en la URL ni en el almacenamiento del navegador', async () => {
    const { c } = await crear();
    llenar(c);
    await c.crear();
    expect(
      JSON.stringify({ ...localStorage }) +
        JSON.stringify({ ...sessionStorage }),
    ).not.toContain('una-clave-larga');
  });

  it('el resumen muestra lo elegido', async () => {
    const { f, c } = await crear();
    llenar(c, { nit: '1234567' });
    f.detectChanges();
    const resumen = el(f).querySelector('.registro-resumen')?.textContent ?? '';
    expect(resumen).toContain('Tienda Ana');
    expect(resumen).toContain('1234567');
    expect(resumen).toContain('Régimen General');
    expect(resumen).toContain('PPP');
    expect(resumen).toContain('ana@correo.com');
  });
});

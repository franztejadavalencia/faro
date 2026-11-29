import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

import { SessionService } from '@services/auth/session.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import {
  cambiosSinEnviarGuard,
  ConDatosSinEnviar,
} from './cambios-sin-enviar.guard';

describe('cambiosSinEnviarGuard', () => {
  let confirmar: jasmine.Spy;
  let hasToken: jasmine.Spy;

  beforeEach(() => {
    confirmar = jasmine.createSpy('confirmar');
    hasToken = jasmine.createSpy('hasToken').and.returnValue(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: ConfirmacionService, useValue: { confirmar } },
        { provide: SessionService, useValue: { hasToken } },
      ],
    });
  });

  function ejecutar(componente: ConDatosSinEnviar) {
    return TestBed.runInInjectionContext(() =>
      cambiosSinEnviarGuard(
        componente,
        {} as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
        {} as RouterStateSnapshot,
      ),
    );
  }

  it('sin cambios deja salir sin preguntar', () => {
    expect(ejecutar({ haySinEnviar: () => false })).toBeTrue();
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('con cambios pregunta; «Salir» deja salir', async () => {
    confirmar.and.resolveTo(true);
    expect(await ejecutar({ haySinEnviar: () => true })).toBeTrue();
    expect(confirmar).toHaveBeenCalledOnceWith(
      jasmine.objectContaining({
        titulo: 'Hay cambios sin guardar',
        textoAceptar: 'Salir',
        textoCancelar: 'Quedarme',
      }),
    );
  });

  it('con cambios, «Quedarme» no deja salir', async () => {
    confirmar.and.resolveTo(false);
    expect(await ejecutar({ haySinEnviar: () => true })).toBeFalse();
  });

  it('usa el texto propio de la pantalla si lo tiene', async () => {
    confirmar.and.resolveTo(true);
    await ejecutar({
      haySinEnviar: () => true,
      textoSalir: () => 'El carrito tiene 3 productos.',
    });
    expect(confirmar.calls.mostRecent().args[0].mensaje).toBe(
      'El carrito tiene 3 productos.',
    );
  });

  it('sin sesión deja salir aunque haya cambios, sin preguntar (A3)', () => {
    hasToken.and.returnValue(false);
    expect(ejecutar({ haySinEnviar: () => true })).toBeTrue();
    expect(confirmar).not.toHaveBeenCalled();
  });
});

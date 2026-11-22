import { HttpErrorResponse } from '@angular/common/http';
import {
  ApplicationRef,
  computed,
  Injector,
  resource,
  runInInjectionContext,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AvisoService } from '@services/sistema/aviso.service';

import { avisarErrores, valorDe } from './resource.util';

describe('resource.util (SPEC-15 R4)', () => {
  async function recursoConError(status: number) {
    const injector = TestBed.inject(Injector);
    const recurso = runInInjectionContext(injector, () =>
      resource({
        params: () => 1,
        loader: () =>
          Promise.reject(
            new HttpErrorResponse({
              status,
              error: {
                message: 'Error al calcular las existencias de insumos',
              },
            }),
          ),
      }),
    );
    await TestBed.inject(ApplicationRef).whenStable();
    return { injector, recurso };
  }

  it('value() lanza en error; valorDe devuelve undefined y el computed usa el valor por defecto', async () => {
    const { recurso } = await recursoConError(400);
    expect(recurso.status()).toBe('error');
    expect(() => recurso.value()).toThrow();
    const lista = computed(() => valorDe(recurso) ?? []);
    expect(lista()).toEqual([]);
  });

  it('avisarErrores muestra el mensaje del backend', async () => {
    const aviso = spyOn(TestBed.inject(AvisoService), 'errorApi');
    const { injector, recurso } = await recursoConError(400);
    runInInjectionContext(injector, () => avisarErrores(recurso));
    TestBed.tick();
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(
      (aviso.calls.mostRecent().args[0] as HttpErrorResponse).error.message,
    ).toBe('Error al calcular las existencias de insumos');
  });

  it('avisarErrores no repite el 401 (lo avisa el interceptor)', async () => {
    const aviso = spyOn(TestBed.inject(AvisoService), 'errorApi');
    const { injector, recurso } = await recursoConError(401);
    runInInjectionContext(injector, () => avisarErrores(recurso));
    TestBed.tick();
    expect(aviso).not.toHaveBeenCalled();
  });
});

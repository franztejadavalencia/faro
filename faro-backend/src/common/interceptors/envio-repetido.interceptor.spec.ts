import { ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { comoRepetido } from '../utils/envio-repetido.util';
import { EnvioRepetidoInterceptor } from './envio-repetido.interceptor';

function contexto() {
  const status = jest.fn();
  const ctx = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ExecutionContext;
  return { ctx, status };
}

describe('EnvioRepetidoInterceptor (decisión 119)', () => {
  const interceptor = new EnvioRepetidoInterceptor();

  it('lo guardado con la misma clave responde 200 y la marca no viaja en el JSON', async () => {
    const { ctx, status } = contexto();
    const venta = comoRepetido({ idVenta: 9 });
    const respuesta = await lastValueFrom(
      interceptor.intercept(ctx, { handle: () => of(venta) }),
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(JSON.parse(JSON.stringify(respuesta))).toEqual({ idVenta: 9 });
  });

  it('lo creado sigue con el estado de siempre (201)', async () => {
    const { ctx, status } = contexto();
    await lastValueFrom(
      interceptor.intercept(ctx, { handle: () => of({ idVenta: 1 }) }),
    );
    await lastValueFrom(
      interceptor.intercept(ctx, { handle: () => of(undefined) }),
    );
    expect(status).not.toHaveBeenCalled();
  });
});

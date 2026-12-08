import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { CategoriaGasto } from '../models/categoria-gasto.model';
import { CategoriaGastoService } from '../services/categoria-gasto.service';
import { CategoriasGastoComponent } from './categorias-gasto.component';

const LUZ: CategoriaGasto = {
  idCategoriaGasto: 1,
  nombre: 'Luz',
  activa: true,
  cuenta: { idCuenta: 10, codigo: '5.2.1.01', nombre: 'Luz' },
};
const AGUA: CategoriaGasto = {
  idCategoriaGasto: 2,
  nombre: 'Agua',
  activa: false,
  cuenta: { idCuenta: 11, codigo: '5.2.1.02', nombre: 'Agua' },
};

describe('CategoriasGastoComponent', () => {
  let listar: jasmine.Spy;
  let desactivar: jasmine.Spy;
  let reactivar: jasmine.Spy;
  let confirmar: jasmine.Spy;
  let abrir: jasmine.Spy;
  let aviso: jasmine.SpyObj<AvisoService>;

  async function crear(
    p: { crear?: boolean; editar?: boolean; eliminar?: boolean } = {},
  ) {
    const { crear: c = true, editar = true, eliminar = true } = p;
    listar = jasmine
      .createSpy('listar')
      .and.callFake((inactivas: boolean) =>
        of(inactivas ? [LUZ, AGUA] : [LUZ]),
      );
    desactivar = jasmine.createSpy('desactivar').and.returnValue(of(AGUA));
    reactivar = jasmine.createSpy('reactivar').and.returnValue(of(LUZ));
    confirmar = jasmine.createSpy('confirmar').and.resolveTo(true);
    abrir = jasmine
      .createSpy('open')
      .and.callFake(() => ({ afterClosed: () => of(LUZ) }));
    aviso = jasmine.createSpyObj('AvisoService', [
      'exito',
      'error',
      'errorApi',
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        {
          provide: CategoriaGastoService,
          useValue: { listar, desactivar, reactivar },
        },
        {
          provide: SessionService,
          useValue: {
            puedeCrear: () => c,
            puedeEditar: () => editar,
            puedeEliminar: () => eliminar,
          },
        },
        { provide: ConfirmacionService, useValue: { confirmar } },
        { provide: MatDialog, useValue: { open: abrir } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const f = TestBed.createComponent(CategoriasGastoComponent);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const boton = (f: ComponentFixture<unknown>, etiqueta: string) =>
    el(f).querySelector(
      `button[aria-label="${etiqueta}"]`,
    ) as HTMLButtonElement | null;

  it('lista solo las activas con su cuenta 5.2.1.NN', async () => {
    const f = await crear();
    expect(listar).toHaveBeenCalledWith(false);
    expect(el(f).textContent).toContain('5.2.1.01');
    expect(el(f).textContent).not.toContain('Agua');
  });

  it('con el conmutador pide también las inactivas y ofrece reactivar', async () => {
    const f = await crear();
    (
      f.componentInstance as unknown as { alternarInactivas(v: boolean): void }
    ).alternarInactivas(true);
    await f.whenStable();
    f.detectChanges();
    expect(listar).toHaveBeenCalledWith(true);
    expect(el(f).textContent).toContain('Desactivada');
    boton(f, 'Reactivar categoría')!.click();
    await f.whenStable();
    expect(reactivar).toHaveBeenCalledOnceWith(2);
    expect(aviso.exito).toHaveBeenCalledWith('Categoría reactivada.');
  });

  it('desactivar pide confirmación; si la rechaza no llama al backend', async () => {
    const f = await crear();
    confirmar.and.resolveTo(false);
    boton(f, 'Desactivar categoría')!.click();
    await f.whenStable();
    expect(desactivar).not.toHaveBeenCalled();
    confirmar.and.resolveTo(true);
    boton(f, 'Desactivar categoría')!.click();
    await f.whenStable();
    expect(desactivar).toHaveBeenCalledOnceWith(1);
  });

  it('el 409 al reactivar sale en el aviso con el texto del backend', async () => {
    const f = await crear();
    reactivar.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );
    await (
      f.componentInstance as unknown as {
        reactivar(c: CategoriaGasto): Promise<void>;
      }
    ).reactivar(AGUA);
    expect(aviso.errorApi).toHaveBeenCalled();
  });

  it('nueva y renombrar abren el diálogo y recargan al guardar', async () => {
    const f = await crear();
    boton(f, 'Renombrar categoría')!.click();
    expect(abrir.calls.mostRecent().args[1].data).toEqual({ categoria: LUZ });
    await f.whenStable();
    expect(listar.calls.count()).toBe(2);
  });

  it('los permisos ocultan los botones', async () => {
    const f = await crear({ crear: false, editar: false, eliminar: false });
    expect(
      el(f).querySelector('button[aria-label], tbody button, header button'),
    ).toBeNull();
  });
});

import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { MODULOS } from '@shared/constants/modulos';
import { CategoriaGasto } from '../models/categoria-gasto.model';
import { CategoriaGastoService } from '../services/categoria-gasto.service';
import {
  CategoriaGastoFormData,
  CategoriaGastoFormDialogComponent,
} from './categoria-gasto-form-dialog.component';

/**
 * Categorías de gasto indirecto (V1b, `/configuracion/categorias-gasto`, módulo `categorias_gasto`):
 * cada una tiene su subcuenta `5.2.1.NN`. Crear, renombrar (renombra también la subcuenta), desactivar y
 * reactivar. El backend decide (409 con un nombre repetido entre las activas o con 99 subcuentas): aquí
 * solo se ocultan los botones sin permiso y el texto del backend sale en el aviso.
 */
@Component({
  selector: 'app-categorias-gasto',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatSlideToggleModule,
    MatTableModule,
    MatTooltipModule,
  ],
  templateUrl: './categorias-gasto.component.html',
  styleUrl: './categorias-gasto.component.scss',
})
export class CategoriasGastoComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly dialog = inject(MatDialog);
  private readonly servicio = inject(CategoriaGastoService);
  private readonly session = inject(SessionService);

  protected readonly columnas = ['cuenta', 'nombre', 'estado', 'acciones'];
  protected readonly categorias = signal<CategoriaGasto[]>([]);
  protected readonly verInactivas = signal(false);
  protected readonly cargando = signal(false);

  protected readonly puedeCrear = computed(() =>
    this.session.puedeCrear(MODULOS.CATEGORIAS_GASTO),
  );
  protected readonly puedeEditar = computed(() =>
    this.session.puedeEditar(MODULOS.CATEGORIAS_GASTO),
  );
  protected readonly puedeEliminar = computed(() =>
    this.session.puedeEliminar(MODULOS.CATEGORIAS_GASTO),
  );

  ngOnInit(): void {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.categorias.set(
        await firstValueFrom(this.servicio.listar(this.verInactivas())),
      );
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron cargar las categorías');
    } finally {
      this.cargando.set(false);
    }
  }

  protected alternarInactivas(ver: boolean): void {
    this.verInactivas.set(ver);
    void this.cargar();
  }

  protected nueva(): void {
    this.abrirForm({});
  }

  protected renombrar(categoria: CategoriaGasto): void {
    this.abrirForm({ categoria });
  }

  protected async desactivar(categoria: CategoriaGasto): Promise<void> {
    const acepta = await this.confirmacion.confirmar({
      titulo: 'Desactivar categoría',
      mensaje:
        `¿Desactivar la categoría «${categoria.nombre}»? Ya no se podrá elegir en gastos nuevos. ` +
        `Su cuenta ${categoria.cuenta.codigo} y los gastos ya registrados no se tocan, y puede reactivarla cuando quiera.`,
      textoAceptar: 'Desactivar',
      peligro: true,
    });
    if (!acepta) return;
    try {
      await firstValueFrom(
        this.servicio.desactivar(categoria.idCategoriaGasto),
      );
      this.aviso.exito('Categoría desactivada.');
      await this.cargar();
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo desactivar la categoría');
    }
  }

  protected async reactivar(categoria: CategoriaGasto): Promise<void> {
    try {
      await firstValueFrom(this.servicio.reactivar(categoria.idCategoriaGasto));
      this.aviso.exito('Categoría reactivada.');
      await this.cargar();
    } catch (error) {
      // 409: ya hay una activa con ese nombre; el aviso trae el texto del backend.
      this.aviso.errorApi(error, 'No se pudo reactivar la categoría');
    }
  }

  private abrirForm(data: CategoriaGastoFormData): void {
    const ref = this.dialog.open<
      CategoriaGastoFormDialogComponent,
      CategoriaGastoFormData,
      CategoriaGasto
    >(CategoriaGastoFormDialogComponent, {
      data,
      width: 'min(480px, 94vw)',
      disableClose: true,
    });
    ref.afterClosed().subscribe((categoria) => {
      if (categoria) void this.cargar();
    });
  }
}

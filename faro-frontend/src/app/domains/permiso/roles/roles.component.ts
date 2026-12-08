import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { MODULOS } from '@shared/constants/modulos';
import { Rol } from '../models/rol.model';
import {
  RolFormData,
  RolFormDialogComponent,
} from '../rol-form/rol-form-dialog.component';
import { RolService } from '../services/rol.service';

export const MOTIVO_ROL_FIJO =
  'El rol Dueño es fijo: no se edita ni se elimina';

/**
 * Roles del negocio (F6b, `/seguridad/roles`, módulo `roles`): el Dueño (fijo) y los propios. «Permisos»
 * lleva a la matriz. El backend decide (409 con usuarios activos o con el rol fijo): aquí solo se
 * ocultan los botones sin permiso y se deshabilitan los del rol fijo.
 */
@Component({
  selector: 'app-roles',
  imports: [MatButtonModule, MatIconModule, MatTableModule, MatTooltipModule],
  templateUrl: './roles.component.html',
  styleUrl: './roles.component.scss',
})
export class RolesComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly servicio = inject(RolService);
  private readonly session = inject(SessionService);

  protected readonly columnas = ['nombre', 'descripcion', 'tipo', 'acciones'];
  protected readonly roles = signal<Rol[]>([]);
  protected readonly cargando = signal(false);
  protected readonly motivoFijo = MOTIVO_ROL_FIJO;

  protected readonly puedeCrear = computed(() =>
    this.session.puedeCrear(MODULOS.ROLES),
  );
  protected readonly puedeEditar = computed(() =>
    this.session.puedeEditar(MODULOS.ROLES),
  );
  protected readonly puedeEliminar = computed(() =>
    this.session.puedeEliminar(MODULOS.ROLES),
  );

  ngOnInit(): void {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.roles.set(await firstValueFrom(this.servicio.listar()));
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron cargar los roles');
    } finally {
      this.cargando.set(false);
    }
  }

  protected nuevo(): void {
    this.abrirForm({});
  }

  protected editar(rol: Rol): void {
    this.abrirForm({ rol });
  }

  protected permisos(rol: Rol): void {
    void this.router.navigate([
      '/seguridad/roles',
      rol.idRolUsuario,
      'permisos',
    ]);
  }

  protected async eliminar(rol: Rol): Promise<void> {
    const acepta = await this.confirmacion.confirmar({
      titulo: 'Eliminar rol',
      mensaje: `¿Eliminar el rol «${rol.nombre}»? Si tiene usuarios activos no se podrá.`,
      textoAceptar: 'Eliminar',
      peligro: true,
    });
    if (!acepta) return;
    try {
      await firstValueFrom(this.servicio.eliminar(rol.idRolUsuario));
      this.aviso.exito('Rol eliminado.');
      await this.cargar();
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo eliminar el rol');
    }
  }

  private abrirForm(data: RolFormData): void {
    const ref = this.dialog.open<RolFormDialogComponent, RolFormData, Rol>(
      RolFormDialogComponent,
      { data, width: 'min(480px, 94vw)', disableClose: true },
    );
    ref.afterClosed().subscribe((rol) => {
      if (rol) void this.cargar();
    });
  }
}

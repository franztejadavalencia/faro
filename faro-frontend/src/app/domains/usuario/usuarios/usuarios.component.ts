import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { MODULOS } from '@shared/constants/modulos';
import { EstadoUsuario, Usuario } from '../models/usuario.model';
import { UsuarioService } from '../services/usuario.service';
import {
  RestablecerClaveData,
  RestablecerClaveDialogComponent,
} from '../restablecer-clave/restablecer-clave-dialog.component';
import {
  UsuarioFormData,
  UsuarioFormDialogComponent,
} from '../usuario-form/usuario-form-dialog.component';

export const MOTIVO_FILA_PROPIA = 'No puede actuar sobre su propio usuario';
export const MOTIVO_DUENO = 'El Dueño no se modifica desde aquí';
export const MOTIVO_DE_BAJA = 'El usuario está dado de baja';

/** Texto sin tildes ni mayúsculas, para el buscador local. */
const plano = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * Usuarios del negocio (F6a, `/seguridad/usuarios`, módulo `usuarios`). El backend es la autoridad
 * (jerarquía, anti-escalada, decisión 38): aquí solo se **ocultan** los botones sin permiso y se
 * **deshabilitan** los que el backend rechazaría con un 409 (la fila propia, el Dueño, una baja).
 */
@Component({
  selector: 'app-usuarios',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTableModule,
    MatTooltipModule,
  ],
  templateUrl: './usuarios.component.html',
  styleUrl: './usuarios.component.scss',
})
export class UsuariosComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly dialog = inject(MatDialog);
  private readonly session = inject(SessionService);
  private readonly servicio = inject(UsuarioService);

  protected readonly columnas = [
    'nombre',
    'usuario',
    'rol',
    'estado',
    'acciones',
  ];
  protected readonly estado = signal<EstadoUsuario>('ACTIVOS');
  protected readonly busqueda = signal('');
  protected readonly usuarios = signal<Usuario[]>([]);
  protected readonly cargando = signal(false);

  protected readonly puedeCrear = computed(() =>
    this.session.puedeCrear(MODULOS.USUARIOS),
  );
  protected readonly puedeEditar = computed(() =>
    this.session.puedeEditar(MODULOS.USUARIOS),
  );
  protected readonly puedeEliminar = computed(() =>
    this.session.puedeEliminar(MODULOS.USUARIOS),
  );

  protected readonly filtrados = computed(() => {
    const q = plano(this.busqueda().trim());
    if (!q) return this.usuarios();
    return this.usuarios().filter((u) =>
      plano(`${u.nombre} ${u.usuario}`).includes(q),
    );
  });

  ngOnInit(): void {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.usuarios.set(
        await firstValueFrom(this.servicio.listar(this.estado())),
      );
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron cargar los usuarios');
    } finally {
      this.cargando.set(false);
    }
  }

  protected cambiarEstado(estado: EstadoUsuario): void {
    this.estado.set(estado);
    void this.cargar();
  }

  /** Por qué no se puede actuar sobre esa fila (`null` si se puede). El backend decide igual. */
  protected motivoBloqueo(u: Usuario): string | null {
    if (!u.activo) return MOTIVO_DE_BAJA;
    if (u.idUsuario === this.session.usuario()?.id) return MOTIVO_FILA_PROPIA;
    if (u.rol.esFijo) return MOTIVO_DUENO;
    return null;
  }

  protected nuevo(): void {
    this.abrirForm({});
  }

  protected editar(u: Usuario): void {
    this.abrirForm({ usuario: u });
  }

  protected restablecer(u: Usuario): void {
    this.dialog.open<
      RestablecerClaveDialogComponent,
      RestablecerClaveData,
      boolean
    >(RestablecerClaveDialogComponent, {
      data: { usuario: u },
      width: 'min(480px, 94vw)',
      disableClose: true,
    });
  }

  protected async desbloquear(u: Usuario): Promise<void> {
    const acepta = await this.confirmacion.confirmar({
      titulo: 'Desbloquear usuario',
      mensaje: `¿Desbloquear a ${u.nombre}? Podrá volver a intentar entrar.`,
      textoAceptar: 'Desbloquear',
    });
    if (!acepta) return;
    try {
      await firstValueFrom(this.servicio.desbloquear(u.idUsuario));
      this.aviso.exito('Usuario desbloqueado.');
      await this.cargar();
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo desbloquear');
    }
  }

  protected async darDeBaja(u: Usuario): Promise<void> {
    const acepta = await this.confirmacion.confirmar({
      titulo: 'Dar de baja',
      mensaje:
        `¿Dar de baja a ${u.nombre}? Ya no podrá entrar. ` +
        'Sus movimientos y su historial se conservan.',
      textoAceptar: 'Dar de baja',
      peligro: true,
    });
    if (!acepta) return;
    try {
      await firstValueFrom(this.servicio.darDeBaja(u.idUsuario));
      this.aviso.exito('Usuario dado de baja.');
      await this.cargar();
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo dar de baja');
    }
  }

  private abrirForm(data: UsuarioFormData): void {
    const ref = this.dialog.open<
      UsuarioFormDialogComponent,
      UsuarioFormData,
      boolean
    >(UsuarioFormDialogComponent, {
      data,
      width: 'min(600px, 94vw)',
      disableClose: true,
    });
    ref.afterClosed().subscribe((guardado) => {
      if (guardado) void this.cargar();
    });
  }
}

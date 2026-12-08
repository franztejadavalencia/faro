import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { firstValueFrom } from 'rxjs';

import { ConDatosSinEnviar } from '@core/guards/cambios-sin-enviar.guard';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MODULOS } from '@shared/constants/modulos';
import {
  FilaMatriz,
  claveDePar,
  columnasDe,
  filasDe,
  mismosPares,
  paresActivos,
  permisosDeClaves,
} from '../utils/matriz.util';
import { MatrizRol } from '../models/rol.model';
import { RolService } from '../services/rol.service';

export const MOTIVO_DUENO_MATRIZ =
  'El rol Dueño tiene todos los permisos y no se edita.';
export const MOTIVO_ROL_PROPIO =
  'No puede editar los permisos de su propio rol.';
export const MOTIVO_SIN_PERMISO_ROLES = 'No tiene permiso para editar roles.';
export const MOTIVO_SIN_PAR =
  'Su rol no tiene este permiso: no puede darlo ni quitarlo.';

/**
 * Matriz de permisos de un rol (F6b, decisiones 44, 45 y 99): una fila por módulo (agrupadas), una
 * columna por opción y una casilla donde el módulo la admite. Se guarda con **un solo** `PUT` con el
 * conjunto completo. Solo lectura para el Dueño (fijo), para el rol del propio editor y sin
 * `roles.editar`; las casillas de pares que el editor **no tiene** quedan deshabilitadas (anti-escalada).
 * El backend es la autoridad: si aun así responde 403 o 409, el aviso trae su texto.
 */
@Component({
  selector: 'app-matriz-permisos',
  imports: [
    MatButtonModule,
    MatCheckboxModule,
    MatIconModule,
    MatTableModule,
    MatTooltipModule,
    RouterLink,
  ],
  templateUrl: './matriz-permisos.component.html',
  styleUrl: './matriz-permisos.component.scss',
})
export class MatrizPermisosComponent implements OnInit, ConDatosSinEnviar {
  private readonly aviso = inject(AvisoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly servicio = inject(RolService);
  private readonly session = inject(SessionService);

  protected readonly matriz = signal<MatrizRol | null>(null);
  protected readonly original = signal<ReadonlySet<string>>(new Set());
  protected readonly seleccion = signal<ReadonlySet<string>>(new Set());
  protected readonly cargando = signal(true);
  protected readonly guardando = signal(false);

  protected readonly columnas = computed(() =>
    columnasDe(this.matriz()?.modulos ?? []),
  );
  protected readonly columnasTabla = computed(() => [
    'modulo',
    ...this.columnas().map((c) => c.codigo),
  ]);
  protected readonly filas = computed(() =>
    filasDe(this.matriz()?.modulos ?? []),
  );

  /** Por qué la matriz no se puede editar (`null` = se puede). */
  protected readonly motivoSoloLectura = computed<string | null>(() => {
    const m = this.matriz();
    if (!m) return null;
    if (m.rol.esFijo) return MOTIVO_DUENO_MATRIZ;
    if (this.session.usuario()?.rol === m.rol.nombre) return MOTIVO_ROL_PROPIO;
    if (!this.session.puedeEditar(MODULOS.ROLES))
      return MOTIVO_SIN_PERMISO_ROLES;
    return null;
  });

  protected readonly hayCambios = computed(
    () => !mismosPares(this.seleccion(), this.original()),
  );

  protected readonly esGrupo = (_: number, fila: FilaMatriz): boolean =>
    fila.tipo === 'grupo';
  protected readonly esModulo = (_: number, fila: FilaMatriz): boolean =>
    fila.tipo === 'modulo';

  ngOnInit(): void {
    void this.cargar();
  }

  haySinEnviar(): boolean {
    return this.hayCambios();
  }

  protected marcado(modulo: string, opcion: string): boolean {
    return this.seleccion().has(claveDePar(modulo, opcion));
  }

  /** Por qué una casilla no se puede tocar (`null` = se puede). */
  protected motivoCasilla(modulo: string, opcion: string): string | null {
    const lectura = this.motivoSoloLectura();
    if (lectura) return lectura;
    return this.session.tieneOpcionModuloSistema(modulo, opcion)
      ? null
      : MOTIVO_SIN_PAR;
  }

  protected admite(fila: FilaMatriz, opcion: string): boolean {
    return (
      fila.tipo === 'modulo' &&
      fila.modulo.opciones.some((o) => o.codigo === opcion)
    );
  }

  protected alternar(modulo: string, opcion: string, marcado: boolean): void {
    const nueva = new Set(this.seleccion());
    const clave = claveDePar(modulo, opcion);
    if (marcado) nueva.add(clave);
    else nueva.delete(clave);
    this.seleccion.set(nueva);
  }

  protected descartar(): void {
    this.seleccion.set(new Set(this.original()));
  }

  protected async guardar(): Promise<void> {
    const matriz = this.matriz();
    if (!matriz || this.guardando() || !this.hayCambios()) return;
    this.guardando.set(true);
    try {
      this.aplicar(
        await firstValueFrom(
          this.servicio.guardarPermisos(
            matriz.rol.idRolUsuario,
            permisosDeClaves(this.seleccion()),
          ),
        ),
      );
      this.aviso.exito('Permisos guardados.');
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron guardar los permisos');
    } finally {
      this.guardando.set(false);
    }
  }

  private async cargar(): Promise<void> {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      void this.router.navigate(['/seguridad/roles']);
      return;
    }
    try {
      this.aplicar(await firstValueFrom(this.servicio.matriz(id)));
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo cargar la matriz de permisos');
    } finally {
      this.cargando.set(false);
    }
  }

  private aplicar(matriz: MatrizRol): void {
    this.matriz.set(matriz);
    const activos = paresActivos(matriz.modulos);
    this.original.set(activos);
    this.seleccion.set(new Set(activos));
  }
}

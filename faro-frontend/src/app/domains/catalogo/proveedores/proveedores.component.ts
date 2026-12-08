import {
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  debounceTime,
  distinctUntilChanged,
  firstValueFrom,
  Subject,
} from 'rxjs';

import { TAMANO_PAGINA } from '@models/http/pagina.model';
import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { ConfirmacionService } from '@services/sistema/confirmacion.service';
import { MODULOS } from '@shared/constants/modulos';
import { Proveedor } from '../models/proveedor.model';
import { ProveedorService } from '../services/proveedor.service';
import {
  ProveedorFormData,
  ProveedorFormDialogComponent,
} from './proveedor-form-dialog.component';

export const ESPERA_BUSQUEDA_MS = 300;

/**
 * Proveedores del negocio (V2b, `/proveedores`, módulo `proveedores`): lista paginada en el servidor con
 * búsqueda por documento o nombre y conmutador de desactivados. El alta busca una persona o la crea en el
 * mismo formulario. El backend decide (409 si la persona ya es proveedor, si es usuario o al reactivar): aquí
 * solo se ocultan los botones sin permiso.
 */
@Component({
  selector: 'app-proveedores',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatSlideToggleModule,
    MatTableModule,
    MatTooltipModule,
  ],
  templateUrl: './proveedores.component.html',
  styleUrl: './proveedores.component.scss',
})
export class ProveedoresComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly servicio = inject(ProveedorService);
  private readonly session = inject(SessionService);
  private readonly escrito = new Subject<string>();

  protected readonly columnas = [
    'nombre',
    'tipo',
    'documento',
    'correo',
    'telefono',
    'estado',
    'acciones',
  ];
  protected readonly tamano = TAMANO_PAGINA;
  protected readonly proveedores = signal<Proveedor[]>([]);
  protected readonly total = signal(0);
  protected readonly pagina = signal(1);
  protected readonly q = signal('');
  protected readonly verInactivos = signal(false);
  protected readonly cargando = signal(false);

  protected readonly puedeCrear = computed(() =>
    this.session.puedeCrear(MODULOS.PROVEEDORES),
  );
  protected readonly puedeEditar = computed(() =>
    this.session.puedeEditar(MODULOS.PROVEEDORES),
  );
  protected readonly puedeEliminar = computed(() =>
    this.session.puedeEliminar(MODULOS.PROVEEDORES),
  );

  ngOnInit(): void {
    this.escrito
      .pipe(
        debounceTime(ESPERA_BUSQUEDA_MS),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((texto) => {
        this.q.set(texto.trim());
        this.pagina.set(1);
        void this.cargar();
      });
    void this.cargar();
  }

  protected buscar(texto: string): void {
    this.escrito.next(texto);
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      const pagina = await firstValueFrom(
        this.servicio.listar({
          q: this.q(),
          incluirInactivos: this.verInactivos() || undefined,
          pagina: this.pagina(),
          tamano: this.tamano,
        }),
      );
      this.proveedores.set(pagina.items);
      this.total.set(pagina.total);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron cargar los proveedores');
    } finally {
      this.cargando.set(false);
    }
  }

  protected alternarInactivos(ver: boolean): void {
    this.verInactivos.set(ver);
    this.pagina.set(1);
    void this.cargar();
  }

  protected cambiarPagina(evento: PageEvent): void {
    this.pagina.set(evento.pageIndex + 1);
    void this.cargar();
  }

  protected documento(p: Proveedor): string {
    return p.documento ? `${p.tipoDocumento ?? ''} ${p.documento}`.trim() : '—';
  }

  protected nuevo(): void {
    this.abrirForm({});
  }

  protected editar(proveedor: Proveedor): void {
    this.abrirForm({ proveedor });
  }

  protected async desactivar(proveedor: Proveedor): Promise<void> {
    const acepta = await this.confirmacion.confirmar({
      titulo: 'Desactivar proveedor',
      mensaje:
        `¿Desactivar a «${proveedor.nombre}»? Ya no se podrá elegir en compras nuevas. ` +
        'Sus compras anteriores y su ficha de persona no se tocan, y puede reactivarlo cuando quiera.',
      textoAceptar: 'Desactivar',
      peligro: true,
    });
    if (!acepta) return;
    try {
      await firstValueFrom(this.servicio.desactivar(proveedor.idProveedor));
      this.aviso.exito('Proveedor desactivado.');
      await this.cargar();
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo desactivar el proveedor');
    }
  }

  protected async reactivar(proveedor: Proveedor): Promise<void> {
    try {
      await firstValueFrom(this.servicio.reactivar(proveedor.idProveedor));
      this.aviso.exito('Proveedor reactivado.');
      await this.cargar();
    } catch (error) {
      // 409: la persona está desactivada o ya es proveedor activo por otra ficha.
      this.aviso.errorApi(error, 'No se pudo reactivar el proveedor');
    }
  }

  private abrirForm(data: ProveedorFormData): void {
    const ref = this.dialog.open<
      ProveedorFormDialogComponent,
      ProveedorFormData,
      Proveedor
    >(ProveedorFormDialogComponent, {
      data,
      width: 'min(560px, 94vw)',
      disableClose: true,
    });
    ref.afterClosed().subscribe((proveedor) => {
      if (proveedor) void this.cargar();
    });
  }
}

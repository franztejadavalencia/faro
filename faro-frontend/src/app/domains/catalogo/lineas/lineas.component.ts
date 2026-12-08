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
import { MODULOS } from '@shared/constants/modulos';
import { Linea } from '../models/linea.model';
import { LineaService } from '../services/linea.service';
import {
  DesactivarLineaData,
  DesactivarLineaDialogComponent,
} from './desactivar-linea-dialog.component';
import {
  LineaFormData,
  LineaFormDialogComponent,
} from './linea-form-dialog.component';

export const ESPERA_BUSQUEDA_MS = 300;

/**
 * Líneas de productos (V2a, `/lineas`, módulo `lineas`): lista paginada en el servidor, con búsqueda por
 * nombre y conmutador de desactivadas. El backend decide (409 al desactivar una línea con productos
 * activos o al repetir un nombre): aquí solo se ocultan los botones sin permiso.
 */
@Component({
  selector: 'app-lineas',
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
  templateUrl: './lineas.component.html',
  styleUrl: './lineas.component.scss',
})
export class LineasComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly servicio = inject(LineaService);
  private readonly session = inject(SessionService);
  private readonly escrito = new Subject<string>();

  protected readonly columnas = ['nombre', 'estado', 'acciones'];
  protected readonly tamano = TAMANO_PAGINA;
  protected readonly lineas = signal<Linea[]>([]);
  protected readonly total = signal(0);
  protected readonly pagina = signal(1);
  protected readonly q = signal('');
  protected readonly verInactivas = signal(false);
  protected readonly cargando = signal(false);

  protected readonly puedeCrear = computed(() =>
    this.session.puedeCrear(MODULOS.LINEAS),
  );
  protected readonly puedeEditar = computed(() =>
    this.session.puedeEditar(MODULOS.LINEAS),
  );
  protected readonly puedeEliminar = computed(() =>
    this.session.puedeEliminar(MODULOS.LINEAS),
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
          incluirInactivas: this.verInactivas() || undefined,
          pagina: this.pagina(),
          tamano: this.tamano,
        }),
      );
      this.lineas.set(pagina.items);
      this.total.set(pagina.total);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron cargar las líneas');
    } finally {
      this.cargando.set(false);
    }
  }

  protected alternarInactivas(ver: boolean): void {
    this.verInactivas.set(ver);
    this.pagina.set(1);
    void this.cargar();
  }

  protected cambiarPagina(evento: PageEvent): void {
    this.pagina.set(evento.pageIndex + 1);
    void this.cargar();
  }

  protected nueva(): void {
    this.abrirForm({});
  }

  protected renombrar(linea: Linea): void {
    this.abrirForm({ linea });
  }

  protected async desactivar(linea: Linea): Promise<void> {
    const ref = this.dialog.open<
      DesactivarLineaDialogComponent,
      DesactivarLineaData,
      boolean
    >(DesactivarLineaDialogComponent, {
      data: { linea },
      width: 'min(480px, 94vw)',
      disableClose: true,
    });
    if ((await firstValueFrom(ref.afterClosed())) !== true) return;
    try {
      await firstValueFrom(this.servicio.desactivar(linea.idLinea));
      this.aviso.exito('Línea desactivada.');
      await this.cargar();
    } catch (error) {
      // 409: tiene productos activos; el aviso trae el texto del backend.
      this.aviso.errorApi(error, 'No se pudo desactivar la línea');
    }
  }

  protected async reactivar(linea: Linea): Promise<void> {
    try {
      await firstValueFrom(this.servicio.reactivar(linea.idLinea));
      this.aviso.exito('Línea reactivada.');
      await this.cargar();
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo reactivar la línea');
    }
  }

  private abrirForm(data: LineaFormData): void {
    const ref = this.dialog.open<
      LineaFormDialogComponent,
      LineaFormData,
      Linea
    >(LineaFormDialogComponent, {
      data,
      width: 'min(480px, 94vw)',
      disableClose: true,
    });
    ref.afterClosed().subscribe((linea) => {
      if (linea) void this.cargar();
    });
  }
}

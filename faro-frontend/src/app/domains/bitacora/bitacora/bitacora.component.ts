import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { format, isAfter, isValid, parseISO } from 'date-fns';
import { firstValueFrom } from 'rxjs';

import { TAMANO_PAGINA } from '@models/http/pagina.model';
import { AvisoService } from '@services/sistema/aviso.service';
import { ComboboxComponent } from '@shared/components/combobox/combobox.component';
import { FormatoFechaPipe } from '@shared/pipes/formato-fecha.pipe';
import { Usuario } from '../../usuario/models/usuario.model';
import { UsuarioService } from '../../usuario/services/usuario.service';
import { FiltroBitacora, RegistroBitacora } from '../models/bitacora.model';
import { BitacoraService } from '../services/bitacora.service';
import { paresDeDetalle } from '../utils/detalle.util';
import { etiquetaDeEvento } from '../utils/etiquetas-eventos';

/** Un evento del filtro: su código y la etiqueta en español. */
export interface OpcionEvento {
  codigo: string;
  etiqueta: string;
}

const aIso = (fecha: Date | null): string | null =>
  fecha && isValid(fecha) ? format(fecha, 'yyyy-MM-dd') : null;
const deIso = (texto: string | null): Date | null => {
  if (!texto) return null;
  const fecha = parseISO(texto);
  return isValid(fecha) ? fecha : null;
};

/**
 * Bitácora del negocio (F6c, `/seguridad/bitacora`, módulo `bitacora`, decisión 104): de lo más reciente a
 * lo más antiguo, paginada en el servidor (50), con filtros de usuario (incluye a los dados de baja), evento
 * (con etiquetas en español) y fechas, que van también en la URL para poder recargar una búsqueda. Cada fila
 * se expande con los datos del evento, siempre como texto. Solo ve su negocio: el backend lo garantiza.
 */
@Component({
  selector: 'app-bitacora',
  imports: [
    ComboboxComponent,
    FormatoFechaPipe,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatTableModule,
    ReactiveFormsModule,
  ],
  templateUrl: './bitacora.component.html',
  styleUrl: './bitacora.component.scss',
})
export class BitacoraComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly bitacora = inject(BitacoraService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly usuarios = inject(UsuarioService);

  protected readonly columnas = ['fecha', 'usuario', 'evento', 'ip', 'detalle'];
  protected readonly tamano = TAMANO_PAGINA;
  protected readonly registros = signal<RegistroBitacora[]>([]);
  protected readonly total = signal(0);
  protected readonly pagina = signal(1);
  protected readonly cargando = signal(false);
  protected readonly opcionesUsuario = signal<Usuario[]>([]);
  protected readonly opcionesEvento = signal<OpcionEvento[]>([]);
  protected readonly expandido = signal<number | null>(null);

  protected readonly form = inject(FormBuilder).group({
    idUsuario: [null as number | null],
    evento: [null as string | null],
    desde: [null as Date | null],
    hasta: [null as Date | null],
  });

  /** «Desde» posterior a «hasta»: no se consulta. */
  protected readonly fechasInvalidas = signal(false);
  protected readonly hayFiltros = computed(() => {
    this.filtrosVersion();
    const v = this.form.getRawValue();
    return !!(v.idUsuario || v.evento || v.desde || v.hasta);
  });
  private readonly filtrosVersion = signal(0);

  protected readonly nombreUsuario = (u: Usuario): string => u.nombre;
  protected readonly idUsuario = (u: Usuario): unknown => u.idUsuario;
  protected readonly loginUsuario = (u: Usuario): string =>
    u.activo ? u.usuario : `${u.usuario} · dado de baja`;
  protected readonly nombreEvento = (e: OpcionEvento): string => e.etiqueta;
  protected readonly codigoEvento = (e: OpcionEvento): unknown => e.codigo;
  protected readonly etiqueta = etiquetaDeEvento;
  protected readonly pares = paresDeDetalle;

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap;
    const idUsuario = Number(q.get('idUsuario'));
    this.form.patchValue({
      idUsuario:
        Number.isInteger(idUsuario) && idUsuario > 0 ? idUsuario : null,
      evento: q.get('evento'),
      desde: deIso(q.get('desde')),
      hasta: deIso(q.get('hasta')),
    });
    const pagina = Number(q.get('pagina'));
    this.pagina.set(Number.isInteger(pagina) && pagina > 0 ? pagina : 1);
    this.form.valueChanges.subscribe(() =>
      this.filtrosVersion.update((n) => n + 1),
    );
    void this.cargarOpciones();
    void this.consultar();
  }

  protected buscar(): void {
    this.pagina.set(1);
    void this.consultar();
  }

  protected limpiar(): void {
    this.form.reset();
    this.buscar();
  }

  protected cambiarPagina(evento: PageEvent): void {
    this.pagina.set(evento.pageIndex + 1);
    void this.consultar();
  }

  protected alternarDetalle(registro: RegistroBitacora): void {
    this.expandido.set(this.expandido() === registro.id ? null : registro.id);
  }

  private filtro(): FiltroBitacora {
    const v = this.form.getRawValue();
    return {
      idUsuario: v.idUsuario,
      evento: v.evento,
      desde: aIso(v.desde),
      hasta: aIso(v.hasta),
    };
  }

  private async consultar(): Promise<void> {
    const v = this.form.getRawValue();
    this.fechasInvalidas.set(
      !!v.desde && !!v.hasta && isAfter(v.desde, v.hasta),
    );
    if (this.fechasInvalidas()) return;
    const filtro = this.filtro();
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        idUsuario: filtro.idUsuario || null,
        evento: filtro.evento || null,
        desde: filtro.desde,
        hasta: filtro.hasta,
        pagina: this.pagina() > 1 ? this.pagina() : null,
      },
    });
    this.cargando.set(true);
    this.expandido.set(null);
    try {
      const pagina = await firstValueFrom(
        this.bitacora.listar({
          ...filtro,
          pagina: this.pagina(),
          tamano: TAMANO_PAGINA,
        }),
      );
      this.registros.set(pagina.items);
      this.total.set(pagina.total);
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo consultar la bitácora');
    } finally {
      this.cargando.set(false);
    }
  }

  private async cargarOpciones(): Promise<void> {
    try {
      const [usuarios, eventos] = await Promise.all([
        firstValueFrom(this.usuarios.listar('TODOS')),
        firstValueFrom(this.bitacora.eventos()),
      ]);
      this.opcionesUsuario.set(usuarios);
      this.opcionesEvento.set(
        eventos
          .map((codigo) => ({ codigo, etiqueta: etiquetaDeEvento(codigo) }))
          .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es')),
      );
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudieron cargar los filtros');
    }
  }
}

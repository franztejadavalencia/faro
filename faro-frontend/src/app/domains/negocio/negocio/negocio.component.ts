import { Component, inject, OnInit, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { firstValueFrom } from 'rxjs';

import { ConDatosSinEnviar } from '@core/guards/cambios-sin-enviar.guard';
import { AvisoService } from '@services/sistema/aviso.service';
import { Negocio, RegimenVigente } from '../models/negocio.model';
import { ProrrateoNegocioComponent } from '../prorrateo/prorrateo-negocio.component';
import { RegimenNegocioComponent } from '../regimen/regimen-negocio.component';
import { NegocioService } from '../services/negocio.service';
import { DatosNegocioComponent } from './datos-negocio.component';

/**
 * Configuración del negocio (V1b, `/configuracion/negocio`, módulo `negocio`): datos, régimen con
 * historial y criterio de prorrateo. Cada sección guarda por separado; al salir con algo sin guardar se
 * pregunta. El backend es la autoridad de los permisos y de las reglas.
 */
@Component({
  selector: 'app-negocio',
  imports: [
    DatosNegocioComponent,
    MatButtonModule,
    ProrrateoNegocioComponent,
    RegimenNegocioComponent,
  ],
  templateUrl: './negocio.component.html',
  styleUrl: './negocio.component.scss',
})
export class NegocioComponent implements OnInit, ConDatosSinEnviar {
  private readonly aviso = inject(AvisoService);
  private readonly servicio = inject(NegocioService);

  protected readonly negocio = signal<Negocio | null>(null);
  protected readonly cargando = signal(true);
  protected readonly fallo = signal(false);

  private readonly datos = viewChild(DatosNegocioComponent);
  private readonly prorrateo = viewChild(ProrrateoNegocioComponent);

  ngOnInit(): void {
    void this.cargar();
  }

  haySinEnviar(): boolean {
    return !!this.datos()?.haySinEnviar() || !!this.prorrateo()?.haySinEnviar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.fallo.set(false);
    try {
      this.negocio.set(await firstValueFrom(this.servicio.obtener()));
    } catch (error) {
      this.fallo.set(true);
      this.aviso.errorApi(error, 'No se pudieron cargar los datos del negocio');
    } finally {
      this.cargando.set(false);
    }
  }

  protected alGuardar(negocio: Negocio): void {
    this.negocio.set(negocio);
  }

  /** Un cambio desde el día 1 del mes en curso o antes rige hoy: es el vigente (decisión 161). */
  protected alCambiarRegimen(vigente: RegimenVigente): void {
    this.negocio.update((n) => (n ? { ...n, regimenVigente: vigente } : n));
  }
}

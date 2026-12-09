import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '@services/auth/session.service';
import { AvisoService } from '@services/sistema/aviso.service';
import { MODULOS } from '@shared/constants/modulos';
import { CuentaDelPlan } from '../models/contabilidad.model';
import { ContabilidadService } from '../services/contabilidad.service';
import {
  filtrarCuentas,
  nivelesDelPlan,
  nombreDeNaturaleza,
  nombreDeTipoCuenta,
} from '../utils/contabilidad.util';

/** Sangría por nivel, en píxeles. */
const SANGRIA = 20;

/**
 * Plan de cuentas (V8, `/contabilidad/plan-cuentas`, módulo `plan_cuentas`): solo lectura. Una tabla en el orden del
 * código, con sangría por nivel (por `idCuentaPadre`), el tipo, la naturaleza y si la cuenta lleva auxiliar por
 * producto o es agrupadora (no recibe movimientos). El buscador filtra en el cliente: el plan es chico. Cada cuenta
 * con movimientos ofrece «Ver mayor» (con `libro_mayor.ver`).
 */
@Component({
  selector: 'app-plan-cuentas',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTableModule,
    RouterLink,
  ],
  templateUrl: './plan-cuentas.component.html',
  styleUrl: './plan-cuentas.component.scss',
})
export class PlanCuentasComponent implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly servicio = inject(ContabilidadService);
  private readonly session = inject(SessionService);

  protected readonly cuentas = signal<CuentaDelPlan[]>([]);
  protected readonly q = signal('');
  protected readonly cargando = signal(false);

  protected readonly niveles = computed(() => nivelesDelPlan(this.cuentas()));
  protected readonly filas = computed(() =>
    filtrarCuentas(this.cuentas(), this.q()),
  );
  protected readonly puedeVerMayor = computed(() =>
    this.session.puedeVer(MODULOS.LIBRO_MAYOR),
  );
  protected readonly columnas = computed(() => [
    'codigo',
    'nombre',
    'tipo',
    'naturaleza',
    'auxiliar',
    'agrupadora',
    ...(this.puedeVerMayor() ? ['acciones'] : []),
  ]);

  protected readonly tipo = nombreDeTipoCuenta;
  protected readonly naturaleza = nombreDeNaturaleza;

  ngOnInit(): void {
    void this.cargar();
  }

  protected buscar(texto: string): void {
    this.q.set(texto);
  }

  /** La sangría del nombre según su nivel en el plan. */
  protected sangria(c: CuentaDelPlan): number {
    return (this.niveles().get(c.idCuenta) ?? 0) * SANGRIA;
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.cuentas.set(await firstValueFrom(this.servicio.planCuentas()));
    } catch (error) {
      this.aviso.errorApi(error, 'No se pudo cargar el plan de cuentas');
    } finally {
      this.cargando.set(false);
    }
  }
}

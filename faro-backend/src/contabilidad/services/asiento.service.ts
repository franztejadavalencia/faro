import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Brackets, EntityManager } from 'typeorm';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { CorrelativoService } from '@plataforma/services/correlativo.service';
import { PeriodoService } from '@plataforma/services/periodo.service';
import { AsientoDetalle } from '../entities/asiento-detalle.entity';
import { Asiento } from '../entities/asiento.entity';
import { Cuenta } from '../entities/cuenta.entity';
import {
  AsientoConstruido,
  COLUMNA_ORIGEN,
  LineaConstruida,
  OrigenAsiento,
} from '../types/asiento.types';
import { glosaDeReversion, invertir } from '../utils/constructores-asiento';
import {
  errorDeFechaReversion,
  validarAsientoConstruido,
} from '../utils/reglas-asiento';

export interface RegistrarAsiento {
  origen: OrigenAsiento;
  /** La fecha del documento. */
  fecha: string;
  construido: AsientoConstruido;
}

export interface RevertirAsiento {
  idAsiento: number;
  /** La fecha de la anulación (decisión 55), calculada por quien anula. */
  fecha: string;
  glosa?: string;
}

interface CuentaResuelta {
  idCuenta: number;
  usaAuxiliarProducto: boolean;
}

/**
 * Asientos automáticos (`architecture.md` §8). Recibe el `manager` de la transacción del documento
 * (§9), no abre otra y toma el negocio del contexto: lee con `NegocioRepository` e inserta con
 * `save(repositorio.create(...))`, así el subscriber pone `id_negocio` y `usuario_registro`
 * (decisión 188). Si algo falla, la transacción del llamador revierte todo, documento incluido.
 */
@Injectable()
export class AsientoService {
  constructor(
    private readonly negocios: NegocioRepositoryFactory,
    private readonly periodos: PeriodoService,
    private readonly correlativos: CorrelativoService,
  ) {}

  /**
   * Registra el asiento `AUTOMATICO` de un documento. Un construido **sin líneas** (documento de
   * valor cero) no se inserta y devuelve `null` (decisión 191); con una sola línea es un bug (500).
   */
  async registrar(
    manager: EntityManager,
    { origen, fecha, construido }: RegistrarAsiento,
  ): Promise<Asiento | null> {
    // 1. Periodo abierto (y negocio FOR SHARE). En un documento ya lo pidió su paso 0/1 (§9):
    //    repetirlo vuelve a pedir bloqueos que la transacción ya tiene.
    await this.periodos.asegurarAbierto(manager, fecha);
    if (construido.lineas.length === 0) return null;
    // 2. Reglas del asiento construido.
    validarAsientoConstruido(construido);
    // 3 y 4. Cuentas del negocio en una consulta, y el auxiliar.
    const cuentas = await this.resolverCuentas(manager, construido.lineas);
    // 5. Correlativo ASIENTO (bloquea su fila hasta el COMMIT, decisión 142).
    const numero = await this.correlativos.siguiente(manager, 'ASIENTO');
    // 6. Inserción.
    return this.insertar(
      manager,
      {
        numero,
        fecha,
        glosa: construido.glosa,
        tipo: 'AUTOMATICO',
        [COLUMNA_ORIGEN[origen.tipo]]: origen.id,
      },
      construido.lineas.map((l, i) => ({
        ...cuentas[i],
        idProducto: l.idProducto,
        debe: l.debe,
        haber: l.haber,
      })),
    );
  }

  /**
   * Asiento inverso de `idAsiento` (decisiones 35 y 55), con el orden de bloqueos de §9: primero
   * el negocio y el periodo (`asegurarAbierto`) y al final el `FOR UPDATE` del original.
   * 404 si no es del negocio; 400 por la fecha o el mes cerrado; 409 si es una reversión o ya
   * se revirtió.
   */
  async revertir(
    manager: EntityManager,
    { idAsiento, fecha, glosa }: RevertirAsiento,
  ): Promise<Asiento> {
    const asientos = this.negocios.para(Asiento, manager);
    // 1. Sin bloqueo: sus columnas no cambian nunca (trigger de solo inserción).
    const original = await asientos.findOne({ where: { idAsiento } });
    if (!original) throw new NotFoundException('No se encontró el asiento.');
    if (original.tipo === 'MANUAL') {
      throw new Error(
        `El asiento N° ${original.numero} es MANUAL: no hay reversión de asientos manuales en la preliminar.`,
      );
    }
    if (original.tipo === 'REVERSION') {
      throw new ConflictException(
        `El asiento N° ${original.numero} es una reversión: no se revierte.`,
      );
    }
    // 2. La fecha de la anulación.
    const error = errorDeFechaReversion(fecha, original);
    if (error) throw new BadRequestException(error);
    // 3. Negocio y periodo (FOR SHARE); 400 si el mes está cerrado.
    await this.periodos.asegurarAbierto(manager, fecha);
    // 4. El original, en exclusivo: dos reversiones del mismo asiento se ponen en fila.
    await asientos.findOne({
      where: { idAsiento },
      lock: { mode: 'pessimistic_write' },
    });
    // 5. Con la fila bloqueada, una consulta nueva ve la reversión que otra transacción confirmó.
    //    La última barrera es uq_asiento_revertido (23505 → 409).
    if (await asientos.exists({ where: { idAsientoRevertido: idAsiento } })) {
      throw new ConflictException(
        `El asiento N° ${original.numero} ya fue revertido.`,
      );
    }
    // 6. Las líneas invertidas, con la cuenta, la copia del auxiliar y el producto del original.
    const lineas = await this.negocios
      .para(AsientoDetalle, manager)
      .find({ where: { idAsiento }, order: { idAsientoDetalle: 'ASC' } });
    const numero = await this.correlativos.siguiente(manager, 'ASIENTO');
    return this.insertar(
      manager,
      {
        numero,
        fecha,
        glosa: glosaDeReversion(original.numero, glosa ?? original.glosa),
        tipo: 'REVERSION',
        idCompra: original.idCompra,
        idVenta: original.idVenta,
        idGasto: original.idGasto,
        idAjusteInventario: original.idAjusteInventario,
        idAsientoRevertido: original.idAsiento,
      },
      invertir(lineas).map((l) => ({
        idCuenta: l.idCuenta,
        usaAuxiliarProducto: l.usaAuxiliarProducto,
        idProducto: l.idProducto,
        debe: l.debe,
        haber: l.haber,
      })),
    );
  }

  /**
   * El asiento `AUTOMATICO` del documento, sin bloqueo (`revertir` bloquea), o `null`: un
   * documento de valor cero no tiene asiento (decisión 191). Quien anula comprueba que su
   * construido no tiene líneas antes de aceptar ese `null`.
   */
  delDocumento(
    manager: EntityManager,
    origen: OrigenAsiento,
  ): Promise<Asiento | null> {
    return this.negocios.para(Asiento, manager).findOne({
      where: { tipo: 'AUTOMATICO', [COLUMNA_ORIGEN[origen.tipo]]: origen.id },
    });
  }

  /**
   * Cuentas del negocio, activas y sin hijas (no se asienta en una agrupadora), en **una**
   * consulta; luego el auxiliar: producto si y solo si la cuenta lo usa. Lo que falla es un bug
   * del documento: `Error` (500).
   */
  private async resolverCuentas(
    manager: EntityManager,
    lineas: readonly LineaConstruida[],
  ): Promise<CuentaResuelta[]> {
    const codigos = new Set<string>();
    const ids = new Set<number>();
    for (const { cuenta } of lineas) {
      if ('codigoSistema' in cuenta) codigos.add(cuenta.codigoSistema);
      else ids.add(cuenta.idCuenta);
    }
    const encontradas = await this.negocios
      .para(Cuenta, manager)
      .createQueryBuilder('c')
      .andWhere('c.idEstado = 1')
      .andWhere(
        new Brackets((o) => {
          o.where('1 = 0');
          if (codigos.size > 0) {
            o.orWhere('c.codigoSistema IN (:...codigos)', {
              codigos: [...codigos],
            });
          }
          if (ids.size > 0) {
            o.orWhere('c.idCuenta IN (:...ids)', { ids: [...ids] });
          }
        }),
      )
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM cuenta h WHERE h.id_cuenta_padre = c.id_cuenta)',
      )
      .getMany();

    return lineas.map(({ cuenta, idProducto }, i) => {
      const encontrada = encontradas.find((c) =>
        'codigoSistema' in cuenta
          ? c.codigoSistema === cuenta.codigoSistema
          : c.idCuenta === cuenta.idCuenta,
      );
      if (!encontrada) {
        throw new Error(
          `La cuenta ${JSON.stringify(cuenta)} de la línea ${i + 1} no existe en el negocio, está inactiva o es agrupadora.`,
        );
      }
      if (encontrada.usaAuxiliarProducto !== (idProducto !== null)) {
        throw new Error(
          `La línea ${i + 1} (cuenta ${JSON.stringify(cuenta)}) ${
            encontrada.usaAuxiliarProducto
              ? 'necesita el producto: la cuenta usa auxiliar'
              : 'no lleva producto: la cuenta no usa auxiliar'
          }.`,
        );
      }
      return {
        idCuenta: encontrada.idCuenta,
        usaAuxiliarProducto: encontrada.usaAuxiliarProducto,
      };
    });
  }

  private async insertar(
    manager: EntityManager,
    cabecera: Partial<Asiento>,
    lineas: Partial<AsientoDetalle>[],
  ): Promise<Asiento> {
    const asientos = manager.getRepository(Asiento);
    const asiento = await asientos.save(asientos.create(cabecera));
    const detalles = manager.getRepository(AsientoDetalle);
    await detalles.save(
      lineas.map((l) =>
        detalles.create({ ...l, idAsiento: asiento.idAsiento }),
      ),
    );
    return asiento;
  }
}

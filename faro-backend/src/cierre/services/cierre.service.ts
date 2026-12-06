import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Decimal } from 'decimal.js';
import { DataSource, EntityManager } from 'typeorm';
import { Reloj } from '@common/reloj/reloj';
import { RequestContextService } from '@common/services/request-context.service';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { aMonto } from '@catalogo/utils/numeros';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { Periodo } from '@plataforma/entities/periodo.entity';
import { idNegocioDelContexto } from '@plataforma/services/contexto-negocio';
import { mesLegible } from '@plataforma/utils/fechas-periodo';
import { EVENTOS_BITACORA } from '@seguridad/constants/eventos-bitacora';
import { Usuario } from '@seguridad/entities/usuario.entity';
import { BitacoraService } from '@seguridad/services/bitacora.service';
import { nombreCompleto } from '@seguridad/utils/nombre-completo';
import {
  CerrarMesDto,
  CierreDto,
  MesDelCierreDto,
  ReabrirMesDto,
  ResumenDelCierreDto,
  UsuarioDelCierreDto,
} from '../dto/cierre.dto';
import { ResultadoMensualProducto } from '../entities/resultado-mensual-producto.entity';
import { ResultadoMensual } from '../entities/resultado-mensual.entity';
import {
  ResultadoDelMes,
  ResultadoMensualService,
} from './resultado-mensual.service';

const CERO = new Decimal(0);

/** `AAAA-MM` ↔ año y mes. */
const partes = (mes: string) => ({
  anio: Number(mes.slice(0, 4)),
  mes: Number(mes.slice(5, 7)),
});
const aMes = (anio: number, mes: number) =>
  `${anio}-${String(mes).padStart(2, '0')}`;
const mesVecino = (mes: string, delta: 1 | -1): string => {
  const { anio, mes: m } = partes(mes);
  const indice = anio * 12 + (m - 1) + delta;
  return aMes(Math.floor(indice / 12), (indice % 12) + 1);
};
const legible = (mes: string) => mesLegible(partes(mes));

/**
 * Cierre y reapertura de mes (spec §4.9; decisiones 39, 140, 175, 176 y 216 a 219). Los meses se
 * bloquean siempre en orden ascendente (A1, decisión 219): el cierre de M toma M−1 `FOR SHARE` y M
 * `FOR UPDATE`; la reapertura de M toma M `FOR UPDATE` y mira M+1 con M ya bloqueado. Así un cierre
 * y una reapertura de meses vecinos se excluyen y el que llega segundo ve lo que el otro confirmó.
 */
@Injectable()
export class CierreService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly negocios: NegocioRepositoryFactory,
    private readonly contexto: RequestContextService,
    private readonly reloj: Reloj,
    private readonly resultados: ResultadoMensualService,
    private readonly bitacora: BitacoraService,
  ) {}

  /**
   * Cierra `mes` (decisión 218: explícito, el siguiente a cerrar; 216: ya terminado), con el cuadre
   * obligatorio y la foto del estado de resultados, en una transacción y en el orden de §9.
   */
  async cerrar(dto: CerrarMesDto): Promise<CierreDto> {
    const idNegocio = idNegocioDelContexto(this.contexto);
    const { mes } = dto;
    const cerrado = await this.dataSource.transaction(async (manager) => {
      // Paso 0: el negocio FOR SHARE (el cambio de régimen y el cierre se esperan).
      const negocio = await this.negocioCompartido(manager, idNegocio);
      const inicio = negocio.fechaInicio.slice(0, 7);
      if (mes < inicio) {
        throw new BadRequestException(
          `El negocio empezó en ${legible(inicio)}: no hay un mes ${legible(mes)} que cerrar.`,
        );
      }
      if (mes >= this.reloj.hoy().slice(0, 7)) {
        throw new BadRequestException(
          `El mes ${legible(mes)} todavía no terminó.`,
        );
      }
      // A1: el mes anterior FOR SHARE, antes que el que se cierra (orden ascendente).
      if (mes > inicio) {
        const anterior = mesVecino(mes, -1);
        const previo = await this.periodo(
          manager,
          anterior,
          'pessimistic_read',
        );
        if (previo?.estado !== 'CERRADO') {
          throw new BadRequestException(
            `Cierre primero ${legible(anterior)}: los meses se cierran en orden.`,
          );
        }
      }
      // El mes: se crea si no tiene fila (un mes vacío, decisión 140) y se toma en exclusivo.
      const { anio, mes: numero } = partes(mes);
      const idUsuario = this.contexto.obtenerIdUsuario() ?? null;
      await manager.query(
        `INSERT INTO periodo (id_negocio, anio, mes, estado, usuario_registro, usuario_modificacion)
         VALUES ($1, $2, $3, 'ABIERTO', $4, $4)
         ON CONFLICT (id_negocio, anio, mes) DO NOTHING`,
        [idNegocio, anio, numero, idUsuario],
      );
      const periodo = (await this.periodo(manager, mes, 'pessimistic_write'))!;
      if (periodo.estado === 'CERRADO') {
        throw new BadRequestException(
          `El mes ${legible(mes)} ya está cerrado.`,
        );
      }

      // Con el periodo bloqueado, ningún documento del mes entra entre una consulta y otra.
      const resultado = await this.resultados.calcular(idNegocio, mes, manager);
      if (!resultado.cuadre.cuadra) {
        throw new BadRequestException(
          `No se puede cerrar ${legible(mes)}: no cuadra ${this.igualdadesQueFallan(resultado)}. Revise el control de cuadre.`,
        );
      }

      // La foto (decisión 176) y el periodo cerrado.
      const cabeceras = manager.getRepository(ResultadoMensual);
      await cabeceras.save(
        cabeceras.create({
          idPeriodo: periodo.idPeriodo,
          criterioProrrateo: resultado.criterio,
          gastoTotal: resultado.gastoTotal,
          gastoSinAsignar: resultado.gastoSinAsignar,
        }),
      );
      const filas = manager.getRepository(ResultadoMensualProducto);
      if (resultado.productos.length > 0) {
        await filas.save(
          resultado.productos.map((p) =>
            filas.create({ idPeriodo: periodo.idPeriodo, ...p }),
          ),
        );
      }
      periodo.estado = 'CERRADO';
      periodo.fechaCierre = new Date();
      periodo.usuarioCierre = idUsuario;
      await manager.getRepository(Periodo).save(periodo);
      return resultado;
    });

    await this.bitacora.registrar(EVENTOS_BITACORA.CIERRE_MES, {
      mes,
      criterio: cerrado.criterio,
      gastoTotal: aMonto(cerrado.gastoTotal),
      gastoSinAsignar: aMonto(cerrado.gastoSinAsignar),
      ...(cerrado.porcentajes
        ? {
            porcentajes: cerrado.porcentajes.map((p) => ({
              idLinea: p.idLinea,
              porcentaje: aMonto(p.porcentaje),
            })),
          }
        : {}),
    });
    return { periodo: await this.mesDto(mes), resumen: this.resumen(cerrado) };
  }

  /**
   * Reabre `mes`, que debe ser el último cerrado (spec §4.9), con motivo: borra la foto (decisión 39)
   * y lo deja `ABIERTO`. M se bloquea antes de mirar M+1 (A1).
   */
  async reabrir(dto: ReabrirMesDto): Promise<CierreDto> {
    const idNegocio = idNegocioDelContexto(this.contexto);
    const { mes, motivo } = dto;
    await this.dataSource.transaction(async (manager) => {
      await this.negocioCompartido(manager, idNegocio);
      const periodo = await this.periodo(manager, mes, 'pessimistic_write');
      if (periodo?.estado !== 'CERRADO') {
        throw new BadRequestException(
          `El mes ${legible(mes)} no está cerrado.`,
        );
      }
      const siguiente = await this.periodo(manager, mesVecino(mes, 1));
      if (siguiente?.estado === 'CERRADO') {
        throw new BadRequestException(
          `Solo se reabre el último mes cerrado: reabra primero ${legible(mesVecino(mes, 1))}.`,
        );
      }
      await manager.delete(ResultadoMensualProducto, {
        idNegocio,
        idPeriodo: periodo.idPeriodo,
      });
      await manager.delete(ResultadoMensual, {
        idNegocio,
        idPeriodo: periodo.idPeriodo,
      });
      periodo.estado = 'ABIERTO';
      periodo.fechaReapertura = new Date();
      periodo.usuarioReapertura = this.contexto.obtenerIdUsuario() ?? null;
      periodo.motivoReapertura = motivo;
      await manager.getRepository(Periodo).save(periodo);
    });
    await this.bitacora.registrar(EVENTOS_BITACORA.REAPERTURA_MES, {
      mes,
      motivo,
    });
    return { periodo: await this.mesDto(mes), resumen: null };
  }

  /** Los meses desde `fecha_inicio` hasta el actual, con su estado (`cierre_mensual.ver`). */
  async listar(): Promise<MesDelCierreDto[]> {
    const idNegocio = idNegocioDelContexto(this.contexto);
    const negocio = await this.dataSource
      .getRepository(Negocio)
      .findOneByOrFail({ idNegocio });
    const periodos = await this.negocios.para(Periodo).find();
    const actual = this.reloj.hoy().slice(0, 7);
    const meses: string[] = [];
    for (
      let m = negocio.fechaInicio.slice(0, 7);
      m <= actual;
      m = mesVecino(m, 1)
    ) {
      meses.push(m);
    }
    const deMes = new Map(periodos.map((p) => [aMes(p.anio, p.mes), p]));
    const usuarios = await this.nombres(
      periodos.flatMap((p) => [p.usuarioCierre, p.usuarioReapertura]),
    );
    const cerrados = meses.filter((m) => deMes.get(m)?.estado === 'CERRADO');
    const ultimo = cerrados.at(-1) ?? null;
    const siguiente = ultimo ? mesVecino(ultimo, 1) : meses[0];
    return meses.map((m) =>
      this.aMesDto(m, deMes.get(m) ?? null, usuarios, {
        cerrable: m === siguiente && m < actual,
        reabrible: m === ultimo,
      }),
    );
  }

  private async mesDto(mes: string): Promise<MesDelCierreDto> {
    return (await this.listar()).find((m) => m.mes === mes)!;
  }

  private aMesDto(
    mes: string,
    periodo: Periodo | null,
    usuarios: ReadonlyMap<number, UsuarioDelCierreDto>,
    banderas: { cerrable: boolean; reabrible: boolean },
  ): MesDelCierreDto {
    const usuario = (id: number | null | undefined) =>
      id ? (usuarios.get(id) ?? null) : null;
    return {
      mes,
      estado: periodo ? periodo.estado : 'SIN_MOVIMIENTOS',
      fechaCierre: periodo?.fechaCierre?.toISOString() ?? null,
      usuarioCierre: usuario(periodo?.usuarioCierre),
      fechaReapertura: periodo?.fechaReapertura?.toISOString() ?? null,
      usuarioReapertura: usuario(periodo?.usuarioReapertura),
      motivoReapertura: periodo?.motivoReapertura ?? null,
      ...banderas,
    };
  }

  private negocioCompartido(manager: EntityManager, idNegocio: number) {
    return manager.getRepository(Negocio).findOneOrFail({
      where: { idNegocio },
      lock: { mode: 'pessimistic_read' },
    });
  }

  private periodo(
    manager: EntityManager,
    mes: string,
    bloqueo?: 'pessimistic_read' | 'pessimistic_write',
  ): Promise<Periodo | null> {
    return this.negocios.para(Periodo, manager).findOne({
      where: partes(mes),
      ...(bloqueo ? { lock: { mode: bloqueo } } : {}),
    });
  }

  private async nombres(
    ids: readonly (number | null)[],
  ): Promise<Map<number, UsuarioDelCierreDto>> {
    const unicos = [...new Set(ids.filter((id): id is number => id !== null))];
    if (unicos.length === 0) return new Map();
    const usuarios = await this.negocios
      .para(Usuario)
      .createQueryBuilder('u')
      .innerJoinAndSelect('u.persona', 'p')
      .andWhere('u.idUsuario IN (:...ids)', { ids: unicos })
      .getMany();
    return new Map(
      usuarios.map((u) => [
        u.idUsuario,
        { idUsuario: u.idUsuario, nombre: nombreCompleto(u.persona!) },
      ]),
    );
  }

  private igualdadesQueFallan(resultado: ResultadoDelMes): string {
    const { cuadre } = resultado;
    const fallan: string[] = [];
    if (!cuadre.inventario.cuadra) {
      fallan.push(
        `el inventario (cuenta ${aMonto(cuadre.inventario.cuenta)}, kardex ${aMonto(cuadre.inventario.kardex)}, ${cuadre.inventario.diferencias.length} producto(s) con diferencia)`,
      );
    }
    if (!cuadre.ventas.cuadra) {
      fallan.push(
        `las ventas (auxiliares ${aMonto(cuadre.ventas.auxiliares)}, cuenta ${aMonto(cuadre.ventas.cuenta)})`,
      );
    }
    if (!cuadre.resultado.cuadra) {
      fallan.push(
        `el resultado (productos ${aMonto(cuadre.resultado.utilidadProductos)}, contable ${aMonto(cuadre.resultado.resultadoContable)})`,
      );
    }
    return fallan.join('; ');
  }

  private resumen(r: ResultadoDelMes): ResumenDelCierreDto {
    const suma = (k: 'ventaNeta' | 'margenContribucion' | 'utilidadNeta') =>
      aMonto(r.productos.reduce((s, p) => s.plus(p[k]), CERO));
    return {
      criterio: r.criterio,
      gastoTotal: aMonto(r.gastoTotal),
      gastoSinAsignar: aMonto(r.gastoSinAsignar),
      cantidadProductos: r.productos.length,
      ventaNeta: suma('ventaNeta'),
      margenContribucion: suma('margenContribucion'),
      utilidadNeta: suma('utilidadNeta'),
    };
  }
}

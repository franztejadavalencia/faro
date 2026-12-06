import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { EntityManager, In, IsNull, MoreThan } from 'typeorm';
import { RequestContextService } from '@common/services/request-context.service';
import { redondearCosto } from '@common/utils/math.utils';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { Producto } from '@catalogo/entities/producto.entity';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { Sucursal } from '@plataforma/entities/sucursal.entity';
import { idNegocioDelContexto } from '@plataforma/services/contexto-negocio';
import { Existencia } from '../entities/existencia.entity';
import { KardexMovimiento } from '../entities/kardex-movimiento.entity';
import { Lote } from '../entities/lote.entity';
import {
  COLUMNA_ORIGEN_KARDEX,
  DatosDeBloqueo,
  ExistenciasBloqueadas,
  marcarBloqueadas,
  OrigenKardex,
} from '../types/inventario.types';
import { errorDeOrdenDeFecha, fechaDeAnulacion } from '../utils/orden-fechas';
import {
  CapaPEPS,
  consumirLotesPEPS,
  entradaPEPS,
  entradaPPP,
  moverSaldo,
  reponerLotesPEPS,
  Saldo,
  salidaPPP,
} from '../utils/valuacion';

export interface EntradaInventario {
  idProducto: number;
  cantidad: Decimal;
  /** El monto de 2 decimales del asiento: la línea de Inventario (decisión 29). */
  valor: Decimal;
  /** El del documento (`compra_detalle.costo_unitario`, el del ajuste). */
  costoUnitario: Decimal;
  origen: OrigenKardex;
}

export interface SalidaInventario {
  idProducto: number;
  cantidad: Decimal;
  origen: OrigenKardex;
}

export interface MovimientoRegistrado {
  /** Σ valores: el costo de la venta, el valor del ajuste o de la entrada. */
  valor: Decimal;
  movimientos: KardexMovimiento[];
}

/** Cantidad para un mensaje: sin ceros de más y con coma decimal. */
const cantidadLegible = (cantidad: Decimal): string =>
  cantidad.toString().replace('.', ',');

/**
 * Existencias, lotes y kardex (`architecture.md` §7 Inventario y §9; decisiones 29, 54 a 56, 58 y
 * 194 a 198). Recibe el `manager` de la transacción del documento y toma el negocio del contexto.
 *
 * Un documento mueve stock así: `bloquearExistencias` (paso 2 de §9) → `registrarEntrada` /
 * `registrarSalida` (paso 4) → el asiento con el valor devuelto (paso 5). Al anular:
 * `bloquearParaAnular` (calcula la fecha de la decisión 55) → `revertirMovimientos`.
 *
 * **Los lotes no se bloquean aparte**: todo lo que escribe un lote tiene antes bloqueada su
 * existencia, que es la llave del producto y la sucursal.
 */
@Injectable()
export class InventarioService {
  constructor(
    private readonly negocios: NegocioRepositoryFactory,
    private readonly contexto: RequestContextService,
  ) {}

  /**
   * Paso 2 de §9: crea las existencias que faltan, las bloquea (`FOR UPDATE`, ordenadas por
   * `id_producto`), bloquea sus productos (`FOR SHARE`, 400 si uno está desactivado, decisión
   * 198) y aplica la regla de orden de fechas (400, decisión 54).
   */
  async bloquearExistencias(
    manager: EntityManager,
    pedido: {
      idSucursal: number;
      idProductos: readonly number[];
      fecha: string;
    },
  ): Promise<ExistenciasBloqueadas> {
    const bloqueo = await this.bloquear(manager, pedido);
    for (const { existencia, nombre } of bloqueo.porProducto.values()) {
      const error = errorDeOrdenDeFecha(pedido.fecha, {
        nombre,
        fechaUltimoMovimiento: existencia.fechaUltimoMovimiento,
      });
      if (error) throw new BadRequestException(error);
    }
    return marcarBloqueadas({ ...bloqueo, fecha: pedido.fecha });
  }

  /**
   * Bloqueo para anular (decisión 55): con las existencias ya bloqueadas, la fecha es
   * `max(fecha original, último movimiento de sus productos)`; si cae en otro mes, 400. La misma
   * fecha la llevan el kardex y el asiento inverso.
   */
  async bloquearParaAnular(
    manager: EntityManager,
    pedido: {
      idSucursal: number;
      idProductos: readonly number[];
      fechaOriginal: string;
    },
  ): Promise<ExistenciasBloqueadas> {
    const bloqueo = await this.bloquear(manager, pedido);
    const { fecha, error } = fechaDeAnulacion(
      pedido.fechaOriginal,
      [...bloqueo.porProducto.values()].map(
        (p) => p.existencia.fechaUltimoMovimiento,
      ),
    );
    if (error) throw new BadRequestException(error);
    return marcarBloqueadas({ ...bloqueo, fecha });
  }

  /** Entrada (compra, ajuste positivo, inicial): kardex `ENTRADA` y, en PEPS, su lote. */
  async registrarEntrada(
    manager: EntityManager,
    bloqueadas: ExistenciasBloqueadas,
    entrada: EntradaInventario,
  ): Promise<MovimientoRegistrado> {
    const { existencia } = this.bloqueadaDe(bloqueadas, entrada.idProducto);
    if (entrada.origen.tipo === 'VENTA_DETALLE') {
      throw new Error('Una venta no origina una entrada (salvo su anulación).');
    }
    if (
      !entrada.cantidad.gt(0) ||
      entrada.valor.isNegative() ||
      entrada.valor.decimalPlaces() > 2 ||
      entrada.costoUnitario.isNegative()
    ) {
      throw new Error(
        `Entrada inválida: cantidad ${entrada.cantidad.toString()}, valor ${entrada.valor.toString()}.`,
      );
    }
    const columna = COLUMNA_ORIGEN_KARDEX[entrada.origen.tipo];
    let idLote: number | null = null;
    if (bloqueadas.metodo === 'PEPS') {
      const lotes = manager.getRepository(Lote);
      const lote = await lotes.save(
        lotes.create({
          idProducto: entrada.idProducto,
          idSucursal: bloqueadas.idSucursal,
          fecha: bloqueadas.fecha,
          [columna]: entrada.origen.id,
          ...entradaPEPS(entrada),
        }),
      );
      idLote = lote.idLote;
    }
    const saldo = entradaPPP(this.saldoDe(existencia), entrada);
    const movimiento = await this.insertarKardex(manager, bloqueadas, {
      idProducto: entrada.idProducto,
      tipo: 'ENTRADA',
      [columna]: entrada.origen.id,
      idLote,
      cantidad: entrada.cantidad,
      costoUnitario: entrada.costoUnitario,
      valor: entrada.valor,
      saldo,
    });
    await this.guardarSaldo(manager, bloqueadas, existencia, saldo);
    return { valor: entrada.valor, movimientos: [movimiento] };
  }

  /**
   * Valor y costo de una salida **sin escribir nada** (decisión 200), con la existencia ya
   * bloqueada: el documento lo guarda en su línea antes del kardex, que necesita el id de la línea
   * (`ajuste_inventario_detalle.valor`, `venta_detalle.costo`). 400 sin stock suficiente.
   * `costoUnitario = redondearCosto(valor / cantidad)`: en PEPS la salida puede cruzar lotes.
   */
  async valuarSalida(
    manager: EntityManager,
    bloqueadas: ExistenciasBloqueadas,
    salida: { idProducto: number; cantidad: Decimal },
  ): Promise<{ valor: Decimal; costoUnitario: Decimal }> {
    const { valor } = await this.calcularSalida(manager, bloqueadas, salida);
    return { valor, costoUnitario: redondearCosto(valor.div(salida.cantidad)) };
  }

  /**
   * Salida (venta, ajuste negativo): 400 sin stock suficiente; en PPP una fila al promedio, en
   * PEPS una fila por lote consumido (decisión 58). Devuelve el valor total (el costo). Con
   * `valorEsperado` (el de `valuarSalida`, que ya está en la línea), un valor distinto es un bug:
   * `Error` (500).
   */
  async registrarSalida(
    manager: EntityManager,
    bloqueadas: ExistenciasBloqueadas,
    salida: SalidaInventario & { valorEsperado?: Decimal },
  ): Promise<MovimientoRegistrado> {
    if (salida.origen.tipo === 'COMPRA_DETALLE') {
      throw new Error('Una compra no origina una salida (salvo su anulación).');
    }
    const calculo = await this.calcularSalida(manager, bloqueadas, salida);
    if (salida.valorEsperado && !salida.valorEsperado.equals(calculo.valor)) {
      throw new Error(
        `La salida del producto ${salida.idProducto} vale ${calculo.valor.toFixed(2)} y su línea dice ${salida.valorEsperado.toFixed(2)}.`,
      );
    }
    const columna = COLUMNA_ORIGEN_KARDEX[salida.origen.tipo];
    const movimientos: KardexMovimiento[] = [];
    let saldo = this.saldoDe(calculo.existencia);
    for (const parte of calculo.partes) {
      saldo = moverSaldo(saldo, parte.cantidad.neg(), parte.valor.neg());
      movimientos.push(
        await this.insertarKardex(manager, bloqueadas, {
          idProducto: salida.idProducto,
          tipo: 'SALIDA',
          [columna]: salida.origen.id,
          idLote: parte.idLote,
          cantidad: parte.cantidad,
          costoUnitario: parte.costoUnitario,
          valor: parte.valor,
          saldo,
        }),
      );
    }
    if (calculo.lotes) {
      await this.guardarLotes(
        manager,
        calculo.lotes.leidos,
        calculo.lotes.nuevos,
      );
    }
    await this.guardarSaldo(manager, bloqueadas, calculo.existencia, saldo);
    return { valor: calculo.valor, movimientos };
  }

  /** La valuación de una salida (PPP o PEPS), sin escribir: la comparten valuar y registrar. */
  private async calcularSalida(
    manager: EntityManager,
    bloqueadas: ExistenciasBloqueadas,
    salida: { idProducto: number; cantidad: Decimal },
  ): Promise<{
    existencia: Existencia;
    valor: Decimal;
    partes: {
      idLote: number | null;
      cantidad: Decimal;
      costoUnitario: Decimal;
      valor: Decimal;
    }[];
    lotes: { leidos: Lote[]; nuevos: CapaPEPS[] } | null;
  }> {
    const { existencia, nombre } = this.bloqueadaDe(
      bloqueadas,
      salida.idProducto,
    );
    if (!salida.cantidad.gt(0)) {
      throw new Error(
        `Salida inválida: cantidad ${salida.cantidad.toString()}.`,
      );
    }
    if (salida.cantidad.gt(existencia.cantidad)) {
      throw new BadRequestException(
        `No hay stock suficiente de «${nombre}»: hay ${cantidadLegible(existencia.cantidad)} y se piden ${cantidadLegible(salida.cantidad)}.`,
      );
    }
    if (bloqueadas.metodo === 'PPP') {
      const valuada = salidaPPP(this.saldoDe(existencia), salida.cantidad);
      return {
        existencia,
        valor: valuada.valor,
        partes: [
          {
            idLote: null,
            cantidad: salida.cantidad,
            costoUnitario: valuada.costoUnitario,
            valor: valuada.valor,
          },
        ],
        lotes: null,
      };
    }
    const leidos = await this.negocios.para(Lote, manager).find({
      where: {
        idProducto: salida.idProducto,
        idSucursal: bloqueadas.idSucursal,
        cantidadSaldo: MoreThan(new Decimal(0)),
      },
      order: { fecha: 'ASC', idLote: 'ASC' },
    });
    const consumo = consumirLotesPEPS(leidos, salida.cantidad);
    return {
      existencia,
      valor: consumo.asignaciones.reduce(
        (t, a) => t.plus(a.valor),
        new Decimal(0),
      ),
      partes: consumo.asignaciones,
      lotes: { leidos, nuevos: consumo.lotes },
    };
  }

  /**
   * Anulación (decisiones 55, 56 y 194): una fila inversa por cada original del detalle, con la
   * misma cantidad, costo y valor. Una salida se repone (en PEPS, a los lotes exactos). Una entrada
   * solo se revierte sin salidas vigentes posteriores (PPP) o con su lote sin consumir (PEPS); si
   * no, 400. Revertir dos veces → 409 (la última barrera es `uq_kardex_revertido`).
   */
  async revertirMovimientos(
    manager: EntityManager,
    bloqueadas: ExistenciasBloqueadas,
    origen: OrigenKardex,
  ): Promise<MovimientoRegistrado> {
    const kardex = this.negocios.para(KardexMovimiento, manager);
    const columna = COLUMNA_ORIGEN_KARDEX[origen.tipo];
    const originales = await kardex.find({
      where: { [columna]: origen.id, idKardexMovimientoRevertido: IsNull() },
      order: { idKardexMovimiento: 'ASC' },
    });
    if (originales.length === 0) {
      throw new Error(
        `La línea ${origen.tipo} ${origen.id} no tiene movimientos de kardex.`,
      );
    }
    const yaRevertido = await kardex.exists({
      where: {
        idKardexMovimientoRevertido: In(
          originales.map((m) => m.idKardexMovimiento),
        ),
      },
    });
    if (yaRevertido) {
      throw new ConflictException(
        'Los movimientos de inventario de esta línea ya fueron revertidos.',
      );
    }

    const inversos: KardexMovimiento[] = [];
    for (const original of originales) {
      const { existencia, nombre } = this.bloqueadaDe(
        bloqueadas,
        original.idProducto,
      );
      let saldo = this.saldoDe(existencia);
      if (original.tipo === 'ENTRADA') {
        await this.exigirEntradaReversible(
          manager,
          bloqueadas,
          original,
          nombre,
        );
        if (original.idLote !== null) {
          const lote = await this.loteDe(manager, original.idLote);
          await this.guardarLotes(
            manager,
            [lote],
            [
              {
                ...lote,
                cantidadSaldo: new Decimal(0),
                valorSaldo: new Decimal(0),
              },
            ],
          );
        }
        saldo = moverSaldo(
          saldo,
          original.cantidad.neg(),
          original.valor.neg(),
        );
      } else {
        if (original.idLote !== null) {
          const lote = await this.loteDe(manager, original.idLote);
          const [repuesto] = reponerLotesPEPS(
            [lote],
            [
              {
                idLote: lote.idLote,
                cantidad: original.cantidad,
                costoUnitario: original.costoUnitario,
                valor: original.valor,
              },
            ],
          );
          await this.guardarLotes(manager, [lote], [repuesto]);
        }
        saldo = moverSaldo(saldo, original.cantidad, original.valor);
      }
      inversos.push(
        await this.insertarKardex(manager, bloqueadas, {
          idProducto: original.idProducto,
          tipo: original.tipo === 'ENTRADA' ? 'SALIDA' : 'ENTRADA',
          [columna]: origen.id,
          idLote: original.idLote,
          idKardexMovimientoRevertido: original.idKardexMovimiento,
          cantidad: original.cantidad,
          costoUnitario: original.costoUnitario,
          valor: original.valor,
          saldo,
        }),
      );
      await this.guardarSaldo(manager, bloqueadas, existencia, saldo);
    }
    const valor = inversos.reduce((s, m) => s.plus(m.valor), new Decimal(0));
    return { valor, movimientos: inversos };
  }

  /** Lo común a los dos bloqueos (paso 2 de §9). */
  private async bloquear(
    manager: EntityManager,
    pedido: { idSucursal: number; idProductos: readonly number[] },
  ): Promise<Omit<DatosDeBloqueo, 'fecha'>> {
    const idNegocio = idNegocioDelContexto(this.contexto);
    const ids = [...new Set(pedido.idProductos)].sort((a, b) => a - b);
    if (ids.length === 0) throw new Error('No hay productos que bloquear.');
    // A2: `uq_existencia` no lleva id_negocio; la sucursal tiene que ser del negocio.
    const sucursalPropia = await this.negocios
      .para(Sucursal, manager)
      .exists({ where: { idSucursal: pedido.idSucursal } });
    if (!sucursalPropia) {
      throw new Error(
        `La sucursal ${pedido.idSucursal} no es del negocio ${idNegocio}.`,
      );
    }
    // Las que faltan, en orden de id_producto (SQL: la auditoría va a mano).
    const idUsuario = this.contexto.obtenerIdUsuario() ?? null;
    await manager.query(
      `INSERT INTO existencia (id_negocio, id_producto, id_sucursal, usuario_registro, usuario_modificacion)
       SELECT $1, p, $2, $3, $3 FROM unnest($4::int[]) AS p ORDER BY p
       ON CONFLICT (id_producto, id_sucursal) DO NOTHING`,
      [idNegocio, pedido.idSucursal, idUsuario, ids],
    );
    const existencias = await this.negocios.para(Existencia, manager).find({
      where: { idSucursal: pedido.idSucursal, idProducto: In(ids) },
      order: { idProducto: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
    // A2: todo lo pedido, o una existencia de otro negocio se coló por el ON CONFLICT.
    if (existencias.length !== ids.length) {
      throw new Error(
        `Se pidieron ${ids.length} existencias y se bloquearon ${existencias.length}.`,
      );
    }
    // A1 (decisión 198): los productos, FOR SHARE; desactivar los toma FOR UPDATE.
    const productos = await this.negocios.para(Producto, manager).find({
      where: { idProducto: In(ids) },
      order: { idProducto: 'ASC' },
      lock: { mode: 'pessimistic_read' },
    });
    const inactivo = productos.find((p) => p.idEstado !== 1);
    if (inactivo) {
      throw new BadRequestException(
        `El producto «${inactivo.nombre}» está desactivado: reactívelo para registrar o anular este movimiento.`,
      );
    }
    const negocio = await manager
      .getRepository(Negocio)
      .findOneByOrFail({ idNegocio });
    const nombres = new Map(productos.map((p) => [p.idProducto, p.nombre]));
    return {
      metodo: negocio.metodoValuacion,
      idSucursal: pedido.idSucursal,
      porProducto: new Map(
        existencias.map((e) => [
          e.idProducto,
          { existencia: e, nombre: nombres.get(e.idProducto) ?? '' },
        ]),
      ),
    };
  }

  /**
   * Decisión 56 con la 194. PEPS: el lote de la entrada sin consumir. PPP: sin salidas
   * **vigentes** posteriores del producto en la sucursal (una `SALIDA` original —no la inversa de
   * otra entrada— sin una fila que la revierta), con id mayor: por la regla de orden, el orden de
   * los ids es el cronológico.
   */
  private async exigirEntradaReversible(
    manager: EntityManager,
    bloqueadas: ExistenciasBloqueadas,
    entrada: KardexMovimiento,
    nombre: string,
  ): Promise<void> {
    let consumida: boolean;
    if (entrada.idLote !== null) {
      const lote = await this.loteDe(manager, entrada.idLote);
      consumida = !lote.cantidadSaldo.equals(lote.cantidadInicial);
    } else {
      consumida = await this.negocios
        .para(KardexMovimiento, manager)
        .createQueryBuilder('s')
        .andWhere('s.idProducto = :idProducto', {
          idProducto: entrada.idProducto,
        })
        .andWhere('s.idSucursal = :idSucursal', {
          idSucursal: bloqueadas.idSucursal,
        })
        .andWhere(`s.tipo = 'SALIDA'`)
        .andWhere('s.idKardexMovimiento > :id', {
          id: entrada.idKardexMovimiento,
        })
        .andWhere('s.idKardexMovimientoRevertido IS NULL')
        .andWhere(
          'NOT EXISTS (SELECT 1 FROM kardex_movimiento r WHERE r.id_kardex_movimiento_revertido = s.id_kardex_movimiento)',
        )
        .getExists();
    }
    if (consumida) {
      throw new BadRequestException(
        `No se puede anular: el producto «${nombre}» tuvo salidas después de esta entrada. Corrija el error con un ajuste de inventario.`,
      );
    }
  }

  private bloqueadaDe(
    bloqueadas: ExistenciasBloqueadas,
    idProducto: number,
  ): { existencia: Existencia; nombre: string } {
    const bloqueada = bloqueadas.porProducto.get(idProducto);
    if (!bloqueada) {
      throw new Error(
        `La existencia del producto ${idProducto} no está bloqueada.`,
      );
    }
    return bloqueada;
  }

  private saldoDe(existencia: Existencia): Saldo {
    return {
      cantidad: existencia.cantidad,
      valor: existencia.valor,
      costoPromedio: existencia.costoPromedio,
    };
  }

  private async loteDe(manager: EntityManager, idLote: number): Promise<Lote> {
    const lote = await this.negocios
      .para(Lote, manager)
      .findOne({ where: { idLote } });
    if (!lote) throw new Error(`No se encontró el lote ${idLote}.`);
    return lote;
  }

  /** Guarda el saldo nuevo de cada lote tocado sobre su instancia leída (el subscriber audita). */
  private async guardarLotes(
    manager: EntityManager,
    leidos: readonly Lote[],
    nuevos: readonly CapaPEPS[],
  ): Promise<void> {
    const lotes = manager.getRepository(Lote);
    for (const nuevo of nuevos) {
      const lote = leidos.find((l) => l.idLote === nuevo.idLote);
      if (!lote) throw new Error(`El lote ${nuevo.idLote} no se leyó.`);
      lote.cantidadSaldo = nuevo.cantidadSaldo;
      lote.valorSaldo = nuevo.valorSaldo;
      await lotes.save(lote);
    }
  }

  private async guardarSaldo(
    manager: EntityManager,
    bloqueadas: ExistenciasBloqueadas,
    existencia: Existencia,
    saldo: Saldo,
  ): Promise<void> {
    existencia.cantidad = saldo.cantidad;
    existencia.valor = saldo.valor;
    existencia.costoPromedio = saldo.costoPromedio;
    const ultimo = existencia.fechaUltimoMovimiento;
    existencia.fechaUltimoMovimiento =
      ultimo !== null && ultimo > bloqueadas.fecha ? ultimo : bloqueadas.fecha;
    await manager.getRepository(Existencia).save(existencia);
  }

  private insertarKardex(
    manager: EntityManager,
    bloqueadas: ExistenciasBloqueadas,
    fila: Partial<KardexMovimiento> & { saldo: Saldo },
  ): Promise<KardexMovimiento> {
    const { saldo, ...resto } = fila;
    const kardex = manager.getRepository(KardexMovimiento);
    return kardex.save(
      kardex.create({
        ...resto,
        idSucursal: bloqueadas.idSucursal,
        fecha: bloqueadas.fecha,
        saldoCantidad: saldo.cantidad,
        saldoValor: saldo.valor,
      }),
    );
  }
}

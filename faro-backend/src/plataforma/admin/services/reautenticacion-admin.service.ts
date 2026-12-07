import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MENSAJE_SESION_INVALIDA } from '@seguridad/auth/constants/auth.constants';
import {
  estaBloqueado,
  IntentosService,
} from '@seguridad/auth/services/intentos.service';
import { SegundoFactorService } from '@seguridad/auth/services/segundo-factor.service';
import { EVENTOS_BITACORA } from '@seguridad/constants/eventos-bitacora';
import { Usuario } from '@seguridad/entities/usuario.entity';

const MENSAJE_BLOQUEADO =
  'Demasiados intentos fallidos. Intente de nuevo más tarde.';
const MENSAJE_CODIGO = 'El código no es correcto.';

/**
 * Reautenticación del admin de plataforma antes de un cambio sensible sobre la cuenta de un
 * dueño (D16, A1; OWASP ASVS V3.7.1 y NIST 800-63B §7.2): el código **actual** de su 2FA, que
 * siempre tiene. Un fallo responde **400** (no 401: no cierra la sesión por un error de tipeo,
 * decisión 89) y suma al bloqueo del admin (decisión 53); durante el bloqueo no se compara nada.
 */
@Injectable()
export class ReautenticacionAdminService {
  constructor(
    @InjectRepository(Usuario)
    private readonly usuarios: Repository<Usuario>,
    private readonly segundo: SegundoFactorService,
    private readonly intentos: IntentosService,
  ) {}

  async exigirCodigo(idAdmin: number, codigo: string): Promise<void> {
    const admin = await this.usuarios
      .createQueryBuilder('u')
      .addSelect('u.totpSecreto')
      .where('u.idUsuario = :idAdmin', { idAdmin })
      .getOne();
    if (!admin || admin.idNegocio !== null) {
      throw new UnauthorizedException(MENSAJE_SESION_INVALIDA);
    }
    if (estaBloqueado(admin)) {
      throw new HttpException(MENSAJE_BLOQUEADO, HttpStatus.TOO_MANY_REQUESTS);
    }

    const resultado = await this.segundo.comprobarCodigo(admin, codigo);
    if (resultado.valido) {
      await this.intentos.reiniciar(admin);
      return;
    }
    await this.intentos.sumarFallo(
      { idUsuario: admin.idUsuario, idNegocio: null },
      EVENTOS_BITACORA.VERIFICACION_2FA_FALLIDA,
      { motivo: resultado.motivo, contexto: 'REAUTENTICACION_ADMIN' },
    );
    throw new BadRequestException(MENSAJE_CODIGO);
  }
}

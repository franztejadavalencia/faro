import { Pipe, PipeTransform } from '@angular/core';
import { formatDate } from '@angular/common';

import { ZONA_NEGOCIO } from '@shared/constants/zona-horaria';

/**
 * Fecha con el formato de FARO (`dd/MM/yyyy` por defecto), de SIAP-Dev con locale `'es'`. Una fecha
 * `AAAA-MM-DD` se toma como día local (no se corre); un timestamp se muestra en la zona del negocio
 * (`ZONA_NEGOCIO`, La Paz). Sin valor: `'—'`.
 */
@Pipe({ name: 'formatoFecha' })
export class FormatoFechaPipe implements PipeTransform {
  transform(
    value: string | Date | null | undefined,
    formato = 'dd/MM/yyyy',
  ): string {
    if (!value) return '—';
    return formatDate(value, formato, 'es', ZONA_NEGOCIO);
  }
}

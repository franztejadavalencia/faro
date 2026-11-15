import { ApiProperty } from '@nestjs/swagger';

/**
 * Cuerpo de **todo** error de la API (decisión 114, `architecture.md` §10). El
 * mismo Nº va en la cabecera `X-Request-Id`.
 */
export class ErrorApiDto {
  @ApiProperty({ example: 400 })
  statusCode!: number;

  /** Texto, o la lista de errores del `ValidationPipe`. */
  @ApiProperty({
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: 'Los datos no cumplen una regla de validación.',
  })
  message!: string | string[];

  @ApiProperty({ example: 'Bad Request', required: false })
  error?: string;

  @ApiProperty({ example: '0f8fad5b-d9cb-469f-a165-70867728950e' })
  idSolicitud!: string;

  @ApiProperty({ example: 'POST' })
  metodo!: string;

  /** Ruta sin el texto de consulta. */
  @ApiProperty({ example: '/api/usuarios' })
  ruta!: string;
}

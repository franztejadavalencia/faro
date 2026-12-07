import 'reflect-metadata';
import { config } from 'dotenv';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../app.module';
import { Reloj } from '@common/reloj/reloj';
import { RelojFijo } from '@common/reloj/reloj-fijo';
import { RelojSistema } from '@common/reloj/reloj-sistema';
import { validarEntorno } from '../../config/env.validation';
import { adminDemo, claveDemo, exigirEntornoDemo } from './demo/entorno-demo';
import { sembrarDemo } from './demo/escenario-demo';

// Fuera de Nest no hay ConfigModule: este script carga el mismo `.env`.
exigirEntornoDemo(process.env.NODE_ENV, 'faro_dev');
config({ path: '.env.development' });

/**
 * `npm run seed:demo` (decisión 60): 7 meses por los servicios reales con un `RelojFijo`, cada mes
 * cerrado con su cuadre. Solo `NODE_ENV=development` sobre `faro_dev`; se niega si la demo ya existe.
 * Si falla a mitad queda lo ya escrito: borre `faro_dev`, corra `migration:run` y repita.
 */
async function main(): Promise<void> {
  const variables = validarEntorno(process.env);
  exigirEntornoDemo(variables.NODE_ENV, variables.DB_NAME);
  const clave = claveDemo(process.env.DEMO_CLAVE);
  const admin = adminDemo(variables);

  const hoy = new RelojSistema().hoy();
  const reloj = new RelojFijo(hoy);
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Reloj)
    .useValue(reloj)
    .compile();
  const app = await modulo.init();
  try {
    const resumen = await sembrarDemo(app, reloj, {
      hoy,
      clave,
      admin,
      avisar: (texto) => console.log(texto),
    });
    console.log(
      '\nMes      Estado      Venta neta   MC          Gasto      Resultado',
    );
    for (const m of resumen.meses) {
      console.log(
        `${m.mes}  ${m.estado.padEnd(10)}  ${m.ventaNeta.padStart(10)}  ${m.margenContribucion.padStart(10)}  ${m.gastoTotal.padStart(9)}  ${m.resultadoNegocio.padStart(10)}`,
      );
    }
    const d = resumen.documentos;
    console.log(
      `\nDocumentos: ${d.ventas} ventas, ${d.compras} compras, ${d.gastos} gastos, ${d.ajustes} ajustes.`,
    );
    console.log(
      `Usuarios: «demo» (dueño) y «cajero», con DEMO_CLAVE; admin «${admin.usuario}» ${
        resumen.admin.resultado === 'creado'
          ? 'creado'
          : 'ya existía (no se tocó)'
      }, ${resumen.admin.dosFactores ? 'con la 2FA activa' : 'sin 2FA configurada'}.`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

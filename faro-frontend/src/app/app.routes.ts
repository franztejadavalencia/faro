import { Routes } from '@angular/router';

import { authGuard } from '@guards/auth.guard';
import { cambiosSinEnviarGuard } from '@guards/cambios-sin-enviar.guard';
import { debeCambiarClaveGuard } from '@guards/debe-cambiar-clave.guard';
import { permisoGuard } from '@guards/permiso.guard';
import { redirectGuard } from '@guards/redirect.guard';
import { MODULOS } from '@shared/constants/modulos';

/**
 * `/login` sin sesión; el resto cuelga del layout, que exige sesión y, con clave temporal, solo deja
 * entrar a cambiar contraseña. Cada pantalla de módulo que llegue declarará `data: { modulo }` y
 * `permisoGuard` (decisión 121).
 */
export const routes: Routes = [
  {
    path: 'login',
    canActivate: [redirectGuard],
    loadComponent: () =>
      import('./domains/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'registro',
    canActivate: [redirectGuard],
    loadComponent: () =>
      import('./domains/registro/registro/registro.component').then(
        (m) => m.RegistroComponent,
      ),
  },
  {
    path: '',
    canActivate: [authGuard, debeCambiarClaveGuard],
    canActivateChild: [debeCambiarClaveGuard],
    loadComponent: () =>
      import('./layout/layout.component').then((m) => m.LayoutComponent),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./domains/inicio/inicio.component').then(
            (m) => m.InicioComponent,
          ),
      },
      {
        path: 'cambiar-contrasena',
        canDeactivate: [cambiosSinEnviarGuard],
        loadComponent: () =>
          import('./domains/usuario/cambiar-contrasena/cambiar-contrasena.component').then(
            (m) => m.CambiarContrasenaComponent,
          ),
      },
      {
        path: 'seguridad/usuarios',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.USUARIOS },
        loadComponent: () =>
          import('./domains/usuario/usuarios/usuarios.component').then(
            (m) => m.UsuariosComponent,
          ),
      },
      {
        path: 'seguridad/roles',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.ROLES },
        loadComponent: () =>
          import('./domains/permiso/roles/roles.component').then(
            (m) => m.RolesComponent,
          ),
      },
      {
        path: 'seguridad/roles/:id/permisos',
        canActivate: [permisoGuard],
        canDeactivate: [cambiosSinEnviarGuard],
        data: { modulo: MODULOS.ROLES },
        loadComponent: () =>
          import('./domains/permiso/matriz-permisos/matriz-permisos.component').then(
            (m) => m.MatrizPermisosComponent,
          ),
      },
      {
        path: 'seguridad/bitacora',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.BITACORA },
        loadComponent: () =>
          import('./domains/bitacora/bitacora/bitacora.component').then(
            (m) => m.BitacoraComponent,
          ),
      },
      {
        path: 'lineas',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.LINEAS },
        loadComponent: () =>
          import('./domains/catalogo/lineas/lineas.component').then(
            (m) => m.LineasComponent,
          ),
      },
      {
        path: 'productos',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.PRODUCTOS },
        loadComponent: () =>
          import('./domains/catalogo/productos/productos.component').then(
            (m) => m.ProductosComponent,
          ),
      },
      {
        path: 'proveedores',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.PROVEEDORES },
        loadComponent: () =>
          import('./domains/catalogo/proveedores/proveedores.component').then(
            (m) => m.ProveedoresComponent,
          ),
      },
      {
        path: 'inventario',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.INVENTARIO },
        loadComponent: () =>
          import('./domains/inventario/stock/stock.component').then(
            (m) => m.StockComponent,
          ),
      },
      {
        path: 'inventario/kardex/:idProducto',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.INVENTARIO },
        loadComponent: () =>
          import('./domains/inventario/kardex/kardex.component').then(
            (m) => m.KardexComponent,
          ),
      },
      {
        path: 'ajustes-inventario',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.AJUSTES_INVENTARIO },
        loadComponent: () =>
          import('./domains/inventario/ajustes/lista/ajustes.component').then(
            (m) => m.AjustesComponent,
          ),
      },
      {
        // Antes de ':id' para que «nuevo» no se lea como un id.
        path: 'ajustes-inventario/nuevo',
        canActivate: [permisoGuard],
        canDeactivate: [cambiosSinEnviarGuard],
        data: { modulo: MODULOS.AJUSTES_INVENTARIO },
        loadComponent: () =>
          import('./domains/inventario/ajustes/form/ajuste-form.component').then(
            (m) => m.AjusteFormComponent,
          ),
      },
      {
        path: 'ajustes-inventario/:id',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.AJUSTES_INVENTARIO },
        loadComponent: () =>
          import('./domains/inventario/ajustes/detalle/ajuste-detalle.component').then(
            (m) => m.AjusteDetalleComponent,
          ),
      },
      {
        path: 'compras',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.COMPRAS },
        loadComponent: () =>
          import('./domains/compras/lista/compras.component').then(
            (m) => m.ComprasComponent,
          ),
      },
      {
        // Antes de ':id' para que «nueva» no se lea como un id.
        path: 'compras/nueva',
        canActivate: [permisoGuard],
        canDeactivate: [cambiosSinEnviarGuard],
        data: { modulo: MODULOS.COMPRAS },
        loadComponent: () =>
          import('./domains/compras/form/compra-form.component').then(
            (m) => m.CompraFormComponent,
          ),
      },
      {
        path: 'compras/:id',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.COMPRAS },
        loadComponent: () =>
          import('./domains/compras/detalle/compra-detalle.component').then(
            (m) => m.CompraDetalleComponent,
          ),
      },
      {
        path: 'pos',
        canActivate: [permisoGuard],
        canDeactivate: [cambiosSinEnviarGuard],
        data: { modulo: MODULOS.POS },
        loadComponent: () =>
          import('./domains/ventas/pos/pos.component').then(
            (m) => m.PosComponent,
          ),
      },
      {
        path: 'pos/comprobante/:id',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.POS },
        loadComponent: () =>
          import('./domains/ventas/comprobante/comprobante.component').then(
            (m) => m.ComprobanteComponent,
          ),
      },
      {
        path: 'ventas',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.VENTAS },
        loadComponent: () =>
          import('./domains/ventas/lista/ventas.component').then(
            (m) => m.VentasComponent,
          ),
      },
      {
        // Antes de ':id' para que «nueva» no se lea como un id.
        path: 'ventas/nueva',
        canActivate: [permisoGuard],
        canDeactivate: [cambiosSinEnviarGuard],
        data: { modulo: MODULOS.VENTAS },
        loadComponent: () =>
          import('./domains/ventas/form/venta-form.component').then(
            (m) => m.VentaFormComponent,
          ),
      },
      {
        path: 'ventas/:id',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.VENTAS },
        loadComponent: () =>
          import('./domains/ventas/detalle/venta-detalle.component').then(
            (m) => m.VentaDetalleComponent,
          ),
      },
      {
        path: 'gastos',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.GASTOS },
        loadComponent: () =>
          import('./domains/gastos/lista/gastos.component').then(
            (m) => m.GastosComponent,
          ),
      },
      {
        // Las rutas fijas van antes de ':id' para que no se lean como un id.
        path: 'gastos/nuevo',
        canActivate: [permisoGuard],
        canDeactivate: [cambiosSinEnviarGuard],
        data: { modulo: MODULOS.GASTOS },
        loadComponent: () =>
          import('./domains/gastos/form/gasto-form.component').then(
            (m) => m.GastoFormComponent,
          ),
      },
      {
        path: 'gastos/recurrentes',
        canActivate: [permisoGuard],
        canDeactivate: [cambiosSinEnviarGuard],
        data: { modulo: MODULOS.GASTOS },
        loadComponent: () =>
          import('./domains/gastos/recurrentes/recurrentes.component').then(
            (m) => m.RecurrentesComponent,
          ),
      },
      {
        path: 'gastos/:id',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.GASTOS },
        loadComponent: () =>
          import('./domains/gastos/detalle/gasto-detalle.component').then(
            (m) => m.GastoDetalleComponent,
          ),
      },
      {
        path: 'contabilidad/plan-cuentas',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.PLAN_CUENTAS },
        loadComponent: () =>
          import('./domains/contabilidad/plan-cuentas/plan-cuentas.component').then(
            (m) => m.PlanCuentasComponent,
          ),
      },
      {
        path: 'contabilidad/diario',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.LIBRO_DIARIO },
        loadComponent: () =>
          import('./domains/contabilidad/diario/diario.component').then(
            (m) => m.DiarioComponent,
          ),
      },
      {
        path: 'contabilidad/mayor',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.LIBRO_MAYOR },
        loadComponent: () =>
          import('./domains/contabilidad/mayor/mayor.component').then(
            (m) => m.MayorComponent,
          ),
      },
      {
        path: 'contabilidad/cuadre',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.CUADRE },
        loadComponent: () =>
          import('./domains/contabilidad/cuadre/cuadre.component').then(
            (m) => m.CuadreComponent,
          ),
      },
      {
        path: 'cierre',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.CIERRE_MENSUAL },
        loadComponent: () =>
          import('./domains/cierre/cierre/cierre.component').then(
            (m) => m.CierreComponent,
          ),
      },
      {
        path: 'dashboard',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.DASHBOARD },
        loadComponent: () =>
          import('./domains/analisis/dashboard/dashboard.component').then(
            (m) => m.DashboardComponent,
          ),
      },
      {
        path: 'analisis/estado-resultados',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.ESTADO_RESULTADOS },
        loadComponent: () =>
          import('./domains/analisis/estado-resultados/estado-resultados.component').then(
            (m) => m.EstadoResultadosComponent,
          ),
      },
      {
        path: 'analisis/ranking',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.RANKING },
        loadComponent: () =>
          import('./domains/analisis/ranking/ranking.component').then(
            (m) => m.RankingComponent,
          ),
      },
      {
        path: 'plataforma/negocios',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.NEGOCIOS },
        loadComponent: () =>
          import('./domains/plataforma/negocios/negocios.component').then(
            (m) => m.NegociosComponent,
          ),
      },
      {
        path: 'plataforma/bitacora',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.BITACORA_PLATAFORMA },
        loadComponent: () =>
          import('./domains/plataforma/bitacora/bitacora-plataforma.component').then(
            (m) => m.BitacoraPlataformaComponent,
          ),
      },
      {
        path: 'configuracion/negocio',
        canActivate: [permisoGuard],
        canDeactivate: [cambiosSinEnviarGuard],
        data: { modulo: MODULOS.NEGOCIO },
        loadComponent: () =>
          import('./domains/negocio/negocio/negocio.component').then(
            (m) => m.NegocioComponent,
          ),
      },
      {
        path: 'configuracion/categorias-gasto',
        canActivate: [permisoGuard],
        data: { modulo: MODULOS.CATEGORIAS_GASTO },
        loadComponent: () =>
          import('./domains/negocio/categorias-gasto/categorias-gasto.component').then(
            (m) => m.CategoriasGastoComponent,
          ),
      },
      {
        // La 2FA del dueño es una acción de la cuenta (`@SoloAutenticado`): sin módulo; el 403 del
        // backend se explica en la pantalla (F6, respuesta 2).
        path: 'cuenta/seguridad',
        loadComponent: () =>
          import('./domains/cuenta/seguridad/cuenta-seguridad.component').then(
            (m) => m.CuentaSeguridadComponent,
          ),
      },
      {
        path: 'acceso-denegado',
        loadComponent: () =>
          import('@shared/pages/acceso-denegado/acceso-denegado.component').then(
            (m) => m.AccesoDenegadoComponent,
          ),
      },
      {
        path: '**',
        loadComponent: () =>
          import('@shared/pages/no-encontrada/no-encontrada.component').then(
            (m) => m.NoEncontradaComponent,
          ),
      },
    ],
  },
];

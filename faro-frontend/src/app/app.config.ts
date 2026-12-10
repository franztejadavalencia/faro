import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  LOCALE_ID,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideDateFnsAdapter } from '@angular/material-date-fns-adapter';
import { MAT_DATE_LOCALE, MatDateFormats } from '@angular/material/core';
import { MAT_ICON_DEFAULT_OPTIONS } from '@angular/material/icon';
import { provideRouter } from '@angular/router';
import { es } from 'date-fns/locale';
import { provideAvisos } from '@core/components/avisos/avisos.component';
import { sesionExpiradaInterceptor } from '@core/interceptors/sesion-expirada.interceptor';
import { tokenInterceptor } from '@core/interceptors/token.interceptor';
import { providePaginadorEnEspanol } from '@core/utils/paginador-es';
import { routes } from './app.routes';

/** Formatos de fecha de los datepickers (tokens de date-fns): día/mes/año como SIAP. */
export const FORMATOS_FECHA: MatDateFormats = {
  parse: {
    dateInput: 'dd/MM/yyyy',
  },
  display: {
    dateInput: 'dd/MM/yyyy',
    monthYearLabel: 'MMMM yyyy',
    dateA11yLabel: 'PPP',
    monthYearA11yLabel: 'MMMM yyyy',
  },
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // zone.js como SIAP (F1, pregunta 5): los specs que se portan en F3 usan fakeAsync.
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    // Token solo a la API y cierre de sesión ante un 401 (F2, decisión 123).
    provideHttpClient(
      withInterceptors([tokenInterceptor, sesionExpiradaInterceptor]),
    ),
    // Avisos apilados sobre CDK Overlay (decisión 116).
    provideAvisos(),
    providePaginadorEnEspanol(),
    // es-BO: punto de miles y coma decimal, como el pipe moneda (architecture.md §12).
    { provide: LOCALE_ID, useValue: 'es-BO' },
    // date-fns no tiene es-BO: el adaptador de fechas usa es.
    { provide: MAT_DATE_LOCALE, useValue: es },
    provideDateFnsAdapter(FORMATOS_FECHA),
    // Íconos: Material Symbols Outlined autoalojados (decisión 34; F1, pregunta 3).
    {
      provide: MAT_ICON_DEFAULT_OPTIONS,
      useValue: { fontSet: 'material-symbols-outlined' },
    },
  ],
};

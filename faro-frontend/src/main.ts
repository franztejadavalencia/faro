import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import localeEsBo from '@angular/common/locales/es-BO';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';

registerLocaleData(localeEs);
registerLocaleData(localeEsBo);

bootstrapApplication(App, appConfig).catch((err) => console.error(err));

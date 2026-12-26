import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import {
  provideRouter,
  withComponentInputBinding,
  withHashLocation,
  withInMemoryScrolling,
} from '@angular/router';
import { routes } from './app.routes';
import { I18nService } from './core/i18n/i18n.service';
import { ThemeService } from './core/ui/ui.services';

/** Set by the `static` build: static hosts (artifact, GitHub Pages) have no server rewrites, so routes live in the hash. */
declare const STATIC_HOST: boolean | undefined;

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
      ...(typeof STATIC_HOST !== 'undefined' && STATIC_HOST ? [withHashLocation()] : []),
    ),
    provideAppInitializer(() => {
      inject(ThemeService); // apply persisted theme before first paint
      return inject(I18nService).load();
    }),
  ],
};

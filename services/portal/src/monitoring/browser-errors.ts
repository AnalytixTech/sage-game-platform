// Loaded by browser.ts after the page. The same file in every product; the original is in sage-platform.
import { captureException, init } from '@sentry/browser';

export function startErrorReports(dsn: string, clean: (address?: string) => string, early: unknown[]): void {
  init({
    dsn,
    // Errors only: no session counts, and none of the details Sentry collects unless told not to.
    integrations: (all) => all.filter((i) => i.name !== 'BrowserSession'),
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    maxBreadcrumbs: 20,
    // The visitor's own connection, and other people's scripts.
    ignoreErrors: ['ResizeObserver loop', 'Failed to fetch', 'Load failed', 'NetworkError', 'Network Error'],
    denyUrls: [/googlesyndication\.com/, /doubleclick\.net/, /googletagmanager\.com/, /^chrome-extension:/, /^moz-extension:/, /^safari-web-extension:/],
    beforeBreadcrumb(crumb) {
      // Console lines and clicked elements can carry what the person typed or sees.
      if (crumb.category === 'console' || crumb.category?.startsWith('ui.')) return null;
      for (const key of ['url', 'from', 'to']) {
        if (typeof crumb.data?.[key] === 'string') crumb.data[key] = clean(crumb.data[key]);
      }
      return crumb;
    },
    beforeSend(event) {
      if (event.request) event.request = { url: location.origin + clean(event.request.url) };
      for (const e of event.exception?.values ?? []) e.value = e.value?.replace(/[^\s"'(<=:,]+@[^\s"')>,]+/g, '[email]');
      return event;
    },
  });
  for (const error of early) if (error) captureException(error);
}

// Visit counts (Umami) and error reports (GlitchTip) from a browser, both on our own server.
// The same file in every product; the original is sage-platform/ops/monitoring/client/browser.ts.
// No cookies, no account details. Nothing runs on any host that isn't listed, such as a local copy.

export interface Monitoring {
  /** Hosts to run on, each with its visit counter, or null to report errors only (admin sites). */
  hosts: Record<string, string | null>;
  dsn: string;
  /** Addresses with something private in them: what matches is recorded as ":id". Long codes and ids already are. */
  hide?: RegExp[];
  /** Public pages whose ids may be kept, to see which are popular. */
  keep?: RegExp;
}

/** The path alone: nothing after ? or #, and codes and ids replaced by ":id". */
export function cleanPath(address: string, { hide = [], keep }: Pick<Monitoring, 'hide' | 'keep'> = {}): string {
  let path = address.replace(/^https?:\/\/[^/?#]+/, '').replace(/[?#].*$/, '') || '/';
  for (const part of hide) path = path.replace(part, (_all, before) => `${typeof before === 'string' ? before : ''}:id`);
  if (keep?.test(path)) return path;
  return path
    .split('/')
    .map((segment) => (segment.length >= 24 || (segment.length >= 6 && /\d/.test(segment)) ? ':id' : segment))
    .join('/');
}

type Visit = { url?: string; referrer?: string };

export function startMonitoring(options: Monitoring): void {
  if (!(location.hostname in options.hosts)) return;
  const clean = (address = '') => {
    if (!address) return '';
    const own = address.startsWith('/') || address.startsWith(location.origin);
    return own ? cleanPath(address, options) : address.replace(/[?#].*$/, '');
  };

  const early: unknown[] = [];
  const keep = (e: ErrorEvent | PromiseRejectionEvent) => {
    early.push('reason' in e ? e.reason : e.error);
  };
  addEventListener('error', keep);
  addEventListener('unhandledrejection', keep);

  // After the page has loaded, so neither slows the first screen.
  const start = () => {
    const counter = options.hosts[location.hostname];
    if (counter) {
      Object.assign(window, {
        sageVisit: (_type: string, visit: Visit) => ({ ...visit, url: clean(visit.url), referrer: clean(visit.referrer) }),
      });
      const script = document.createElement('script');
      script.src = 'https://analytics.sageanalytix.cloud/script.js';
      script.defer = true;
      Object.assign(script.dataset, { websiteId: counter, beforeSend: 'sageVisit', doNotTrack: 'true' });
      document.head.append(script);
    }
    import('./browser-errors')
      .then(({ startErrorReports }) => {
        removeEventListener('error', keep);
        removeEventListener('unhandledrejection', keep);
        startErrorReports(options.dsn, clean, early);
      })
      .catch(() => {}); // offline or blocked
  };
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}

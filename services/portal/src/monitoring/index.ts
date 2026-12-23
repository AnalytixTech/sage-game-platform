import { startMonitoring } from './browser';

// Our own site only: a portal someone hosts themselves is on another address and sends nothing.
startMonitoring({
  dsn: 'https://3755605ae1cb43729abd574359cf4148@errors.sageanalytix.cloud/22',
  hosts: { 'sagegames.sageanalytix.cloud': '4474defa-d651-4acc-9085-30dce2e1a453' },
  // An app's own pages.
  hide: [/^(\/portal\/apps\/)[^/]+/],
  keep: /^\/portal\/docs\//,
});

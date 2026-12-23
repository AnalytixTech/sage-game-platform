import './styles.css';
import { href } from './router';
import { PREVIEW_PATH } from './preview/message';

const root = document.getElementById('root')!;

if (window.location.pathname === href(PREVIEW_PATH) && window.parent !== window) {
  // A device preview's own page: only the game, with no account, monitoring or visit counts.
  void import('./preview/PreviewFrame').then(({ startPreview }) => startPreview(root));
} else {
  void Promise.all([import('./monitoring'), import('./start')]).then(([, { start }]) => start(root));
}

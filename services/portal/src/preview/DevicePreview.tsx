/**
 * A game on a phone, a tablet or the web, at that screen's real size and shrunk to fit, with a
 * full-screen view for a closer look. The game runs in a frame of its own (PreviewFrame), and the
 * same frame is used in and out of full screen, so opening it never restarts the game.
 */
import { CSSProperties, ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { href } from '../router';
import { Icon, IconName, Segmented } from '../ui';
import { DeviceId, deviceOf, DEVICES, fitScale, outerOf, screenOf } from './devices';
import { isReady, PREVIEW_PATH, PreviewRequest, requestMessage } from './message';

const ICONS: Record<DeviceId, IconName> = { phone: 'phone', tablet: 'tablet', web: 'monitor' };

export function DevicePreview({
  request,
  title,
  onRestart,
  controls,
  initialDevice = 'phone',
  inlineHeight = 720,
}: {
  request: PreviewRequest;
  /** The game's name, for the full-screen bar and screen readers. */
  title: string;
  onRestart: () => void;
  /** Extra controls, shown beside the device picker and in the full-screen bar. */
  controls?: ReactNode;
  initialDevice?: DeviceId;
  /** The most room the device takes in the page. */
  inlineHeight?: number;
}) {
  const [deviceId, setDeviceId] = useState<DeviceId>(initialDevice);
  const [sideways, setSideways] = useState(false);
  const [full, setFull] = useState(false);
  const [actualSize, setActualSize] = useState(false);
  const [space, setSpace] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const [near, setNear] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  const device = deviceOf(deviceId);
  const screen = screenOf(device, sideways);
  const outer = outerOf(device, sideways);
  const fit = fitScale(device, sideways, { width: space.width, height: full ? space.height : inlineHeight });
  const scale = full && actualSize ? 1 : fit;

  // The frame says when it is listening; after that it hears about every change.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.source === frame.current?.contentWindow && isReady(e.data)) setReady(true);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  // A page can hold a dozen games: each starts when it is about to come into view, and then stays.
  useEffect(() => {
    if (near || !stage.current) return;
    const watch = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: '300px' });
    watch.observe(stage.current);
    return () => watch.disconnect();
  }, [near]);
  const message = JSON.stringify(request);
  useEffect(() => {
    if (ready) frame.current?.contentWindow?.postMessage(requestMessage(JSON.parse(message)), window.location.origin);
  }, [ready, message]);

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => {
      const pad = getComputedStyle(el);
      setSpace({
        width: el.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight),
        height: el.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom),
      });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [full]);

  const open = useCallback(() => {
    setFull(true);
    // The browser's own full screen where there is one; the page-wide view works without it (iPhones).
    root.current?.requestFullscreen?.().catch(() => undefined);
  }, []);
  const close = useCallback(() => {
    setFull(false);
    setActualSize(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    opener.current?.focus();
  }, []);

  useEffect(() => {
    if (!full) return;
    const scroll = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    root.current?.querySelector<HTMLElement>('[data-close]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close();
      // Keep Tab inside the full-screen view.
      if (e.key !== 'Tab') return;
      const items = [...root.current!.querySelectorAll<HTMLElement>('button:not(:disabled), select, iframe')].filter((el) => el.offsetParent !== null);
      const edge = e.shiftKey ? items[0] : items[items.length - 1];
      if (document.activeElement === edge) {
        e.preventDefault();
        (e.shiftKey ? items[items.length - 1] : items[0])?.focus();
      }
    };
    // Escape in the browser's full screen leaves it without a key event.
    const onChange = () => !document.fullscreenElement && close();
    document.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.documentElement.style.overflow = scroll;
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onChange);
    };
  }, [full, close]);

  const size = `${screen.width} × ${screen.height}`;
  const shell: CSSProperties = { width: outer.width, height: outer.height, padding: device.bezel, borderRadius: device.radius, transform: `scale(${scale})` };

  return (
    <div ref={root} className={`preview ${full ? 'full' : ''}`} role={full ? 'dialog' : undefined} aria-modal={full || undefined} aria-label={full ? `${title} preview` : undefined}>
      <div className="preview-bar">
        {full && <strong className="preview-title">{title}</strong>}
        <Segmented
          label="Screen"
          value={deviceId}
          options={DEVICES.map((d) => [d.id, d.label, ICONS[d.id]] as const)}
          onChange={(id) => {
            setDeviceId(id);
            setActualSize(false);
          }}
        />
        {controls}
        <span className="preview-size" data-testid="preview-size">
          {size} · {Math.round(scale * 100)}%
        </span>
        <div className="preview-actions">
          <button type="button" className="icon-button" aria-label="Rotate" title="Rotate" aria-pressed={sideways && device.rotates} disabled={!device.rotates} onClick={() => setSideways((s) => !s)}>
            <Icon name="rotate" size={17} />
          </button>
          <button type="button" className="icon-button" aria-label="Start again" title="Start again" onClick={onRestart}>
            <Icon name="refresh" size={17} />
          </button>
          {full && (
            <button type="button" className="ghost small" aria-pressed={actualSize} disabled={fit === 1} onClick={() => setActualSize((a) => !a)}>
              {actualSize ? 'Fit to screen' : 'Actual size'}
            </button>
          )}
          {full ? (
            <button type="button" className="icon-button" data-close aria-label="Close full screen" title="Close full screen (Esc)" onClick={close}>
              <Icon name="close" size={17} />
            </button>
          ) : (
            <button type="button" ref={opener} className="ghost small" onClick={open}>
              <Icon name="expand" size={15} /> Full screen
            </button>
          )}
        </div>
      </div>
      <div className="preview-stage" ref={stage}>
        <div className="preview-fit" style={{ width: outer.width * scale, height: outer.height * scale }}>
          <div className={`device-shell ${device.id}`} style={shell}>
            {device.bar > 0 && (
              <div className="device-bar" style={{ height: device.bar }} aria-hidden>
                <i /><i /><i />
                <span>yourapp.com</span>
              </div>
            )}
            {near && <iframe ref={frame} src={href(PREVIEW_PATH)} title={`${title} on a ${device.label.toLowerCase()} screen, ${size}`} style={{ width: screen.width, height: screen.height, borderRadius: device.bar ? `0 0 ${device.radius - 1}px ${device.radius - 1}px` : device.radius - device.bezel }} />}
          </div>
        </div>
      </div>
    </div>
  );
}

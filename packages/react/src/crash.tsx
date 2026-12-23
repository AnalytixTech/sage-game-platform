import React, { CSSProperties } from 'react';
import { SageLabels } from '@sagegames/react-headless';

const button: CSSProperties = { minHeight: 48, borderRadius: 12, padding: '0 16px', font: 'inherit', fontWeight: 700, cursor: 'pointer' };

/**
 * Shown when a game stops working on screen. Plain on purpose: fixed colours and no theme, slots or
 * SDK components, since one of those may be what crashed.
 */
export function CrashView({ labels, onRetry, onClose }: { labels: SageLabels; onRetry: () => void; onClose?: () => void }) {
  return (
    <div
      role="alert"
      data-testid="sage-crash"
      dir={labels.direction}
      style={{ margin: 16, padding: 24, borderRadius: 16, border: '1px solid #d1d5db', background: '#ffffff', color: '#111827', display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'center', fontFamily: 'system-ui, sans-serif', fontSize: 16, lineHeight: 1.4 }}
    >
      <p style={{ margin: 0 }}>{labels.gameCrashed}</p>
      <button type="button" data-testid="sage-crash-retry" onClick={onRetry} style={{ ...button, border: 'none', background: '#111827', color: '#ffffff' }}>
        {labels.tryAgain}
      </button>
      {onClose && (
        <button type="button" data-testid="sage-crash-close" onClick={onClose} style={{ ...button, border: '1px solid #6b7280', background: '#ffffff', color: '#111827' }}>
          {labels.close}
        </button>
      )}
    </div>
  );
}

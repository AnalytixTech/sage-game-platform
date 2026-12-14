import { ChangeEvent, ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Icon } from '.';

export const PASSWORDS_DIFFER = "Passwords don't match.";

/** The confirm field's error: none while it is empty (`required` covers that) or when it matches. */
export function confirmPasswordError(password: string, confirm: string): string | null {
  return confirm !== '' && confirm !== password ? PASSWORDS_DIFFER : null;
}

/** What the eye button says it will do: it shows the password while hidden, and hides it while shown. */
export const visibilityLabel = (visible: boolean) => (visible ? 'Hide password' : 'Show password');

/**
 * A labelled password input with an eye button that shows or hides what was typed.
 *
 * `error` blocks the form (the browser's own validation) and, once `showError` is set, appears
 * under the field and is read out with it. `success` is a short line shown under the field when
 * there is no error to show (the confirm field uses it for "Passwords match").
 */
export function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  minLength,
  hint,
  error = null,
  showError = false,
  success,
  onBlur,
  onInvalid,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  minLength?: number;
  hint?: ReactNode;
  error?: string | null;
  showError?: boolean;
  success?: string | null;
  onBlur?: () => void;
  onInvalid?: () => void;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // A custom validity message stops the submit like `required` does, so the form can't go out
  // with a mismatched confirmation even if the inline message isn't showing yet.
  useEffect(() => input.current?.setCustomValidity(error ?? ''), [error]);

  const errorShown = Boolean(error && showError);
  const describedBy = [hint ? `${id}-hint` : null, errorShown ? `${id}-error` : success ? `${id}-ok` : null].filter(Boolean).join(' ');

  return (
    <div className="field">
      <label htmlFor={`${id}-input`}>{label}</label>
      <div className="password-field">
        <input
          ref={input}
          id={`${id}-input`}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          // Shown as text, the password must not be autocorrected, capitalised or sent to a spell checker.
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          minLength={minLength}
          value={value}
          aria-invalid={errorShown || undefined}
          aria-describedby={describedBy || undefined}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
          onBlur={onBlur}
          onInvalid={onInvalid}
        />
        <button
          type="button"
          className="password-toggle"
          aria-label={visibilityLabel(visible)}
          aria-controls={`${id}-input`}
          title={visibilityLabel(visible)}
          // Keep focus (and the phone keyboard) in the field when the eye is tapped or clicked.
          // Keyboard users still reach the button with Tab and press it with Enter or Space.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setVisible((v) => !v)}
        >
          <Icon name={visible ? 'eyeOff' : 'eye'} size={20} />
        </button>
      </div>
      {hint && (
        <div id={`${id}-hint`} className="hint">
          {hint}
        </div>
      )}
      {errorShown ? (
        <span id={`${id}-error`} className="field-error" role="alert">
          {error}
        </span>
      ) : (
        success && (
          <span id={`${id}-ok`} className="field-ok">
            <Icon name="check" size={14} /> {success}
          </span>
        )
      )}
    </div>
  );
}

/** The server's password rules (services/api/src/auth/passwords.ts), each with whether `password` meets it. */
export function passwordRules(password: string): { label: string; met: boolean }[] {
  return [
    { label: 'At least 10 characters', met: password.length >= 10 },
    { label: 'An upper case letter', met: /[A-Z]/.test(password) },
    { label: 'A lower case letter', met: /[a-z]/.test(password) },
    { label: 'A number', met: /\d/.test(password) },
  ];
}

/** The rules under a new password, ticked off as they are met (read with the field as its hint). */
export function PasswordRules({ password }: { password: string }) {
  return (
    <ul className="pw-rules">
      {passwordRules(password).map((r) => (
        <li key={r.label} className={r.met ? 'met' : undefined}>
          {r.label}
          {r.met && <span className="sr-only"> (done)</span>}
        </li>
      ))}
    </ul>
  );
}

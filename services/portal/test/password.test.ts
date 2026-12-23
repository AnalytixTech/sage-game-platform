import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AuthPage } from '../src/pages/Auth';
import { confirmPasswordError, PASSWORDS_DIFFER, PasswordField, visibilityLabel } from '../src/ui/password';

const count = (html: string, pattern: RegExp) => html.match(new RegExp(pattern, 'g'))?.length ?? 0;

describe('confirm password', () => {
  it('has no error while the confirmation is empty, so `required` reports it instead', () => {
    expect(confirmPasswordError('Secret12345', '')).toBeNull();
  });

  it('has no error when both match', () => {
    expect(confirmPasswordError('Secret12345', 'Secret12345')).toBeNull();
  });

  it('reports a mismatch, including case and spaces', () => {
    expect(confirmPasswordError('Secret12345', 'Secret1234')).toBe(PASSWORDS_DIFFER);
    expect(confirmPasswordError('Secret12345', 'secret12345')).toBe(PASSWORDS_DIFFER);
    expect(confirmPasswordError('Secret12345', 'Secret12345 ')).toBe(PASSWORDS_DIFFER);
  });
});

describe('password field', () => {
  const render = (props: Partial<Parameters<typeof PasswordField>[0]> = {}) =>
    renderToStaticMarkup(createElement(PasswordField, { label: 'Password', value: '', onChange: () => undefined, autoComplete: 'current-password', ...props }));

  it('starts hidden, with an eye button that says it will show the password', () => {
    const html = render();
    expect(html).toContain('type="password"');
    expect(html).toMatch(/<button type="button" class="password-toggle" aria-label="Show password"/);
    expect(visibilityLabel(false)).toBe('Show password');
    expect(visibilityLabel(true)).toBe('Hide password');
  });

  it('labels the input and points the eye button at it', () => {
    const html = render();
    const id = html.match(/<input[^>]* id="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`<label for="${id}">Password</label>`);
    expect(html).toContain(`aria-controls="${id}"`);
  });

  it('keeps a shown password away from autocorrect and spell checkers', () => {
    const html = render();
    expect(html).toContain('autoCapitalize="none"');
    expect(html).toContain('autoCorrect="off"');
    // React 19 writes spellCheck, 18 spellcheck: the same attribute in HTML.
    expect(html).toMatch(/spellcheck="false"/i);
  });

  it('shows an error only once asked to, and links it to the input', () => {
    expect(render({ error: PASSWORDS_DIFFER })).not.toContain(PASSWORDS_DIFFER);
    const html = render({ error: PASSWORDS_DIFFER, showError: true });
    expect(html).toContain('aria-invalid="true"');
    expect(html).toMatch(/aria-describedby="[^"]*-error"/);
    expect(html).toContain(`role="alert">${PASSWORDS_DIFFER.replace("'", '&#x27;')}</span>`);
  });

  it('shows the success line when there is no error', () => {
    expect(render({ success: 'Passwords match' })).toContain('Passwords match');
    expect(render({ success: 'Passwords match', error: PASSWORDS_DIFFER, showError: true })).not.toContain('Passwords match');
  });
});

describe('sign-up and sign-in pages', () => {
  it('asks for the password twice on sign-up, each with its own eye button', () => {
    const html = renderToStaticMarkup(createElement(AuthPage, { mode: 'signup' }));
    expect(html).toContain('>Password</label>');
    expect(html).toContain('>Confirm password</label>');
    expect(count(html, /type="password"/)).toBe(2);
    expect(count(html, /class="password-toggle"/)).toBe(2);
    expect(count(html, /autoComplete="new-password"/)).toBe(2);
  });

  it('asks for the password once on sign-in, with an eye button', () => {
    const html = renderToStaticMarkup(createElement(AuthPage, { mode: 'signin' }));
    expect(html).not.toContain('Confirm password');
    expect(count(html, /type="password"/)).toBe(1);
    expect(count(html, /class="password-toggle"/)).toBe(1);
    expect(html).toContain('autoComplete="current-password"');
  });

  it('has no password field on the reset-link form', () => {
    const html = renderToStaticMarkup(createElement(AuthPage, { mode: 'forgot' }));
    expect(count(html, /type="password"/)).toBe(0);
  });
});

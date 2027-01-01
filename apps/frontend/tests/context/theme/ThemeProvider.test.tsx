// FILE: tests/context/theme/ThemeProvider.test.tsx
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { THEME_STORAGE_KEY, ThemeProvider, useTheme } from '@/context/theme/ThemeProvider';

function ModeButton() {
  const { mode, toggle } = useTheme();
  return <button onClick={toggle}>{mode}</button>;
}
const renderButton = () => render(<ThemeProvider><ModeButton /></ThemeProvider>);
const shownMode = () => document.documentElement.getAttribute('data-theme');

describe('ThemeProvider', () => {
  beforeEach(() => { localStorage.clear(); document.documentElement.removeAttribute('data-theme'); });

  it('keeps the saved choice on a page that came without the inline script', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    renderButton();
    expect(shownMode()).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('is dark when nothing is saved, like the inline script', () => {
    renderButton();
    expect(shownMode()).toBe('dark');
  });

  it('follows what the inline script set, and saves a change', () => {
    document.documentElement.setAttribute('data-theme', 'light');
    renderButton();
    expect(shownMode()).toBe('light');
    fireEvent.click(screen.getByRole('button'));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });
});

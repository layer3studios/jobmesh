// FILE: tests/hooks/shared/useViewport.test.ts
import { afterEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useViewport } from '@/hooks/shared/useViewport';

const originalWidth = window.innerWidth;

function setWidths(innerWidth: number, layoutWidth: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: innerWidth });
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: layoutWidth });
}

afterEach(() => setWidths(originalWidth, 0));

describe('useViewport', () => {
  it('reads a phone as a phone while the browser is zoomed out on the first frames', () => {
    setWidths(1080, 360);
    const { result } = renderHook(() => useViewport());
    expect(result.current).toMatchObject({ w: 360, width: 360, isMobile: true, isDesktop: false });
  });

  it('keeps the window width on a computer, where only the scrollbar is missing', () => {
    setWidths(1280, 1265);
    const { result } = renderHook(() => useViewport());
    expect(result.current).toMatchObject({ w: 1280, isMobile: false, isWide: true });
  });
});

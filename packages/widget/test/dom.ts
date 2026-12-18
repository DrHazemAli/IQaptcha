import { Window } from 'happy-dom';

/** Install a happy-dom browser environment on globalThis for widget tests. */
export function setupDom(): Window {
  const win = new Window({ url: 'https://host.example/page' });
  const g = globalThis as unknown as Record<string, unknown>;
  g.window = win;
  g.document = win.document;
  g.customElements = win.customElements;
  g.HTMLElement = win.HTMLElement;
  g.Element = win.Element;
  g.Node = win.Node;
  g.Event = win.Event;
  g.CustomEvent = win.CustomEvent;
  g.MouseEvent = win.MouseEvent;
  g.KeyboardEvent = win.KeyboardEvent;
  g.PointerEvent = (win as unknown as Record<string, unknown>).PointerEvent ?? win.MouseEvent;
  g.TouchEvent = (win as unknown as Record<string, unknown>).TouchEvent ?? win.Event;
  g.requestAnimationFrame = win.requestAnimationFrame.bind(win);
  g.cancelAnimationFrame = win.cancelAnimationFrame.bind(win);
  return win;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Poll until predicate returns truthy or time out. */
export async function waitFor<T>(predicate: () => T | null | undefined | false, timeoutMs = 1500, label = 'condition'): Promise<T> {
  const start = Date.now();
  for (;;) {
    const value = predicate();
    if (value) return value;
    if (Date.now() - start > timeoutMs) throw new Error(`waitFor timed out: ${label}`);
    await sleep(8);
  }
}

export const SAMPLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" aria-hidden="true"><path d="M20 20h80v80h-80z" fill="#1B1E23"/><path d="M50 50h20v20h-20z" fill="#E4572E"/></svg>';

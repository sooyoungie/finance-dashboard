import { DOCUMENT } from '@angular/common';
import { effect, inject, Injectable, signal } from '@angular/core';

/**
 * A theme is a named palette. Adding one later means one entry here, one
 * `data-theme` block in styles.scss, and nothing else: every component reads
 * tokens, never hex values, so a new theme re-skins the whole app.
 */
export type Theme = 'light' | 'dark';
export const THEMES: Theme[] = ['light', 'dark'];

const STORAGE_KEY = 'fd-theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  readonly theme = signal<Theme>(this.initial());

  constructor() {
    // Older builds saved the choice under `fd.theme`. Drop the leftover so a
    // stored value can never disagree with the one in use.
    try {
      localStorage.removeItem('fd.theme');
    } catch {
      // Storage can be blocked; the choice then lives for this tab only.
    }
    effect(() => {
      const value = this.theme();
      const root = this.document.documentElement;
      // One attribute carries the whole theme; the `.dark` class stays for
      // the few styles and charts that branch on it directly.
      root.setAttribute('data-theme', value);
      root.classList.toggle('dark', value === 'dark');
      try {
        localStorage.setItem(STORAGE_KEY, value);
      } catch {
        // Storage can be blocked; the choice then lives for this tab only.
      }
    });
  }

  set(value: Theme): void {
    this.theme.set(value);
  }

  toggle(): void {
    this.theme.update((t) => (t === 'dark' ? 'light' : 'dark'));
  }

  private initial(): Theme {
    const saved = localStorage.getItem(STORAGE_KEY) as Theme | null;
    if (saved && THEMES.includes(saved)) {
      return saved;
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
}

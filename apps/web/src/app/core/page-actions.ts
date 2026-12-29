import { Injectable, signal } from '@angular/core';

export interface PageAction {
  label: string;
  icon: string;
  hideInHeader?: boolean;
  run: () => void;
}

/**
 * The one primary action of the current screen, shown in the page head.
 *
 * Screens used to open with a full form card above their content, so the
 * first thing on every page was paperwork. The form now opens from here, and
 * the page leads with what the user came to read.
 */
@Injectable({ providedIn: 'root' })
export class PageActions {
  readonly current = signal<PageAction | null>(null);

  set(action: PageAction): void {
    this.current.set(action);
  }

  clear(): void {
    this.current.set(null);
  }
}

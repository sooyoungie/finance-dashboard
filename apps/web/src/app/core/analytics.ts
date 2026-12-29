import { Injectable, inject } from '@angular/core';
import { filter } from 'rxjs';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../environments/environment';

declare global {
  // eslint-disable-next-line no-var
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * GA4 analytics. The loader is created on the first page view: the measurement
 * script is appended to <head> at that point, so tests, local dev, and any
 * build without an ID never touch the network or define window.gtag.
 */
@Injectable({ providedIn: 'root' })
export class Analytics {
  private readonly router = inject(Router);
  private loaded = false;
  private lastPath: string | null = null;

  constructor() {
    if (!environment.gaMeasurementId) {
      return;
    }
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((e) => this.onNavigation(e as NavigationEnd));
  }

  private onNavigation(event: NavigationEnd): void {
    const path = event.urlAfterRedirects;
    if (path === this.lastPath) {
      return;
    }
    this.lastPath = path;
    this.load();
    // page_location rather than page_path: GA4's automatic page_view from
    // gtag.js also fires on history changes, but this makes the first hit on a
    // cold load deterministic and keeps one event per router navigation.
    this.event('page_view', { page_location: path });
  }

  /** Appends the gtag script once. Safe to call on every navigation. */
  private load(): void {
    if (this.loaded || typeof document === 'undefined') {
      return;
    }
    this.loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function (...args: unknown[]) {
      window.dataLayer!.push(args);
    };
    window.gtag('js', new Date());
    window.gtag('config', environment.gaMeasurementId!, {
      send_page_view: false, // this service emits page_view itself
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${environment.gaMeasurementId}`;
    document.head.appendChild(script);
  }

  /**
   * Sends a GA4 event. No-op when analytics is off (no measurement ID) or the
   * script has not loaded yet, so early events before the first navigation are
   * dropped rather than queued forever.
   */
  event(name: string, params: Record<string, unknown> = {}): void {
    if (!this.loaded || typeof window.gtag !== 'function') {
      return;
    }
    window.gtag('event', name, params);
  }

  /**
   * Sets the signed-in user id on the tracker, so sessions can be counted
   * across devices without sending an email or name. Called on sign-in,
   * registration, and session restore.
   */
  identify(userId: string): void {
    this.event('login', { method: 'session_restore', user_id: userId });
  }
}

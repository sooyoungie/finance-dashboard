import { Component, computed, DestroyRef, effect, HostListener, inject, OnDestroy, signal } from '@angular/core';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/auth/auth.service';
import { ThemeService } from '../../core/theme/theme.service';
import { PageActions } from '../../core/page-actions';
import { Feedback } from '../../shared/feedback.service';
import { UsersApi } from '../../core/api/users.api';

interface NavItem {
  path: string;
  label: string;
  short?: string;
  icon: string;
  exact: boolean;
  /** The dock's centre button: not a destination, it opens the ledger's form. */
  add?: boolean;
}

interface NavGroup {
  label: string | null;
  items: NavItem[];
}

@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatButtonModule,
    MatIconModule,
  ],
  template: `
    <div class="shell">
      <aside class="spine">
        <a class="brand" routerLink="/">
          <img
            src="brand/wordmark-reverse.svg"
            alt="Fincodi"
            width="132"
            height="36"
          />
        </a>

        <nav class="nav">
          @for (group of groups; track $index) {
            @if (group.label) {
              <span class="group-label">{{ group.label }}</span>
            }
            @for (item of group.items; track item.path) {
              <a
                [routerLink]="item.path"
                routerLinkActive="active"
                [routerLinkActiveOptions]="{ exact: item.exact }"
              >
                <mat-icon>{{ item.icon }}</mat-icon>
                <span>{{ item.label }}</span>
              </a>
            }
          }
        </nav>

        <div class="spine-foot">
          <div class="who">
            <!-- The user's picture when there is one, initials when there is
                 not; either way it links to Settings where it is changed. -->
            <a class="avatar-link" routerLink="/settings" aria-label="Settings">
              @if (avatarUrl(); as url) {
                <img
                  class="avatar"
                  [src]="url"
                  [alt]="user()?.displayName || 'Your picture'"
                  width="30"
                  height="30"
                />
              } @else {
                <span class="avatar avatar-initials" aria-hidden="true">{{ initials() }}</span>
              }
            </a>
            <div class="who-text">
              <strong>{{ user()?.displayName || 'You' }}</strong>
              <small>{{ user()?.email }}</small>
            </div>
          </div>
          <div class="foot-actions">
            <button
              mat-icon-button
              routerLink="/settings"
              aria-label="Settings"
            >
              <mat-icon>settings</mat-icon>
            </button>
            <button mat-icon-button (click)="auth.logout()" aria-label="Log out">
              <mat-icon>logout</mat-icon>
            </button>
          </div>
        </div>
      </aside>

      <div class="main">
        <header class="topbar">
          <a class="brand" routerLink="/">
            <img
              [src]="
                theme.theme() === 'dark'
                  ? 'brand/wordmark-reverse.svg'
                  : 'brand/wordmark-primary.svg'
              "
              alt="Fincodi"
              width="114"
              height="31"
            />
          </a>
          <div class="topbar-actions">
            <button
              mat-icon-button
              routerLink="/settings"
              aria-label="Settings"
            >
              <mat-icon>settings</mat-icon>
            </button>
            <button mat-icon-button (click)="auth.logout()" aria-label="Log out">
              <mat-icon>logout</mat-icon>
            </button>
          </div>
        </header>

        <main class="content" id="main" tabindex="-1">
          <header class="page-head">
            <h1>{{ section() }}</h1>
            <span class="rule" aria-hidden="true"></span>
            @if (actions.current(); as action) {
              <button
                mat-flat-button
                class="head-action"
                type="button"
                (click)="action.run()"
              >
                <mat-icon>{{ action.icon }}</mat-icon>
                {{ action.label }}
              </button>
            }
          </header>
          <p class="page-purpose">{{ purpose() }}</p>
          <router-outlet />
        </main>

        <nav class="dock">
          @for (item of dockSlots; track item.label) {
            @if (item.add) {
              <!-- Centre slot: adding an entry is reachable from every screen,
                   which is the one thing the old nine-item dock did not do. -->
              <a
                class="dock-add"
                routerLink="/transactions"
                [queryParams]="{ add: '1' }"
                aria-label="Add a transaction"
              >
                <mat-icon>add</mat-icon>
              </a>
            } @else {
            <a
              [routerLink]="item.path"
              routerLinkActive="active"
              [routerLinkActiveOptions]="{ exact: item.exact }"
            >
              <mat-icon>{{ item.icon }}</mat-icon>
              <span>{{ item.short || item.label }}</span>
            </a>
            }
          }
          <button
            type="button"
            class="dock-more"
            [attr.aria-expanded]="moreOpen()"
            aria-controls="more-sheet"
            (click)="openMore()"
          >
            <mat-icon>more_horiz</mat-icon>
            <span>More</span>
          </button>
        </nav>

        @if (moreOpen()) {
          <div class="sheet-scrim" (click)="closeMore()"></div>
          <div
            class="sheet"
            id="more-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="More destinations"
            tabindex="-1"
          >
            <span class="sheet-grip" aria-hidden="true"></span>
            <div class="sheet-list">
              @for (item of moreItems; track item.path) {
                <a
                  [routerLink]="item.path"
                  routerLinkActive="active"
                  [routerLinkActiveOptions]="{ exact: item.exact }"
                  (click)="closeMore()"
                >
                  <mat-icon>{{ item.icon }}</mat-icon>
                  {{ item.label }}
                </a>
              }
            </div>
            <div class="sheet-actions">
              <button type="button" routerLink="/settings" (click)="closeMore()">
                <mat-icon>settings</mat-icon>
                Settings
              </button>
              <button type="button" (click)="closeAndLogout()">
                <mat-icon>logout</mat-icon>
                Sign out
              </button>
            </div>
          </div>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .shell {
        display: grid;
        grid-template-columns: 248px minmax(0, 1fr);
        min-height: 100dvh;
      }

      /* Pine spine sidebar */
      .spine {
        position: sticky;
        top: 0;
        height: 100dvh;
        display: flex;
        flex-direction: column;
        gap: 26px;
        padding: 26px 14px 14px;
        background: var(--fd-pine);
        color: var(--fd-on-pine);
        border-right: 1px solid color-mix(in srgb, var(--fd-on-pine) 8%, transparent);
      }
      .brand {
        padding: 0 10px;
        display: inline-flex;
        align-items: center;
        align-self: flex-start;
        text-decoration: none;
      }
      .brand img {
        display: block;
        height: 36px;
        width: auto;
      }
      .nav {
        display: flex;
        flex-direction: column;
        gap: 2px;
        flex: 1;
        overflow-y: auto;
        scrollbar-width: thin;
      }
      .group-label {
        padding: 14px 10px 5px;
        font-size: 0.68rem;
        font-weight: 500;
        letter-spacing: 0.02em;
        color: color-mix(in srgb, var(--fd-on-pine) 46%, transparent);
      }
      .nav a {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 10px;
        border-radius: 9px;
        font-size: 0.86rem;
        font-weight: 500;
        text-decoration: none;
        color: var(--fd-on-pine-soft);
        transition: background 0.15s ease, color 0.15s ease;
      }
      .nav a mat-icon {
        font-size: 19px;
        width: 19px;
        height: 19px;
        opacity: 0.9;
      }
      .nav a:hover {
        background: color-mix(in srgb, var(--fd-on-pine) 8%, transparent);
        color: var(--fd-on-pine);
      }
      .nav a.active {
        background: var(--fd-on-pine);
        color: var(--fd-pine);
      }

      .spine-foot {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding-top: 14px;
        border-top: 1px solid color-mix(in srgb, var(--fd-on-pine) 14%, transparent);
      }
      .who {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 0 8px;
        min-width: 0;
      }
      .avatar {
        flex: none;
        display: block;
        width: 30px;
        height: 30px;
        border-radius: 50%;
        object-fit: cover;
      }
      .avatar-initials {
        display: flex;
        align-items: center;
        justify-content: center;
        background: color-mix(in srgb, var(--fd-on-pine) 16%, transparent);
        color: var(--fd-on-pine);
        font-size: 0.72rem;
        font-weight: 600;
        letter-spacing: 0.02em;
      }
      .who-text {
        min-width: 0;
      }
      .who-text strong {
        display: block;
        font-size: 0.8rem;
        font-weight: 600;
        color: var(--fd-on-pine);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .who-text small {
        display: block;
        font-size: 0.68rem;
        color: var(--fd-on-pine-soft);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .foot-actions {
        display: flex;
        gap: 2px;
      }
      .foot-actions .mat-mdc-icon-button {
        color: var(--fd-on-pine-soft);
      }
      /* The footer buttons sit under 19px nav icons; the Material default
         (24px) made them look oversized next to the menu. */
      .foot-actions .mat-mdc-icon-button mat-icon {
        font-size: 19px;
        width: 19px;
        height: 19px;
      }

      /* Main column */
      .main {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .content {
        width: 100%;
        max-width: 1200px;
        margin: 0 auto;
        padding: 34px 38px 56px;
        flex: 1;
      }
      .topbar {
        display: none;
      }
      .page-head {
        display: flex;
        align-items: center;
        gap: 22px;
        margin: 0 0 26px;
      }
      .page-head h1 {
        margin: 0;
        font-size: clamp(1.8rem, 2.3vw, 2.35rem);
        font-weight: 600;
        letter-spacing: -0.035em;
        line-height: 1.05;
      }
      .page-purpose {
        margin: -18px 0 22px;
        font-size: 0.88rem;
        color: var(--fd-ink-soft);
      }
      @media (max-width: 860px) {
        .page-purpose {
          margin: -8px 0 16px;
        }
      }
      .head-action {
        flex: none;
      }
      .head-action mat-icon {
        margin-right: 4px;
      }
      .rule {
        flex: 1;
        align-self: center;
        height: 7px;
        border-bottom: 1px solid var(--fd-line-strong);
        background-image: repeating-linear-gradient(
          to right,
          var(--fd-line-strong) 0 1px,
          transparent 1px 14px
        );
        background-size: 100% 4px;
        background-position: left bottom;
        background-repeat: no-repeat;
        opacity: 0.75;
      }
      .dock {
        display: none;
      }
      .sheet,
      .sheet-scrim {
        display: none;
      }

      @media (max-width: 860px) {
        .shell {
          grid-template-columns: 1fr;
        }
        .spine {
          display: none;
        }
        .topbar {
          position: sticky;
          top: 0;
          z-index: 20;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 14px;
          background: var(--fd-bg);
          border-bottom: 1px solid var(--fd-line);
        }
        .topbar .brand {
          padding: 0;
        }
        .topbar .brand img {
          height: 31px;
          /* The wordmark's glyphs fill the top 77% of its viewBox, so the
             image box centres ~3px above the icon buttons. Shift the image
             down to put the glyph centre on the icon centre. */
          margin-top: 6px;
          margin-bottom: -3px;
        }
        .topbar-actions {
          display: flex;
          gap: 2px;
        }
        .topbar-actions .mat-mdc-icon-button mat-icon {
          font-size: 19px;
          width: 19px;
          height: 19px;
        }
        .content {
          padding: 20px 14px 104px;
        }
        .page-head {
          margin-bottom: 18px;
          gap: 12px;
          min-height: 44px;
        }
        .page-head h1 {
          flex: 1 1 auto;
          font-size: 1.65rem;
          letter-spacing: -0.03em;
        }
        /* On a phone the decorative rule is squeezed into a 78px stub between
           the title and the action, which reads as clutter and leaves the
           button jammed against the title. Drop it and let space-between do
           the separating. */
        .page-head .rule {
          display: none;
        }
        .head-action {
          flex: none;
          padding: 0 14px;
          font-size: 0.84rem;
        }
        .dock {
          position: fixed;
          left: 0;
          right: 0;
          bottom: 0;
          z-index: 20;
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          align-items: end;
          gap: 2px;
          padding: 6px 8px calc(8px + env(safe-area-inset-bottom));
          background: var(--fd-surface);
          border-top: 1px solid var(--fd-line);
        }
        /* Five slots, nothing off-screen. The old row scrolled 611px inside
           375px with no affordance, so four destinations were invisible. */
        .dock a {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 3px;
          padding: 7px 2px 5px;
          border-radius: 10px;
          font-size: 0.64rem;
          font-weight: 500;
          text-decoration: none;
          white-space: nowrap;
          color: var(--fd-ink-soft);
        }
        .dock a mat-icon {
          font-size: 22px;
          width: 22px;
          height: 22px;
        }
        .dock a.active {
          color: var(--fd-ink);
          background: var(--fd-surface-2);
          font-weight: 600;
        }
        .dock-add {
          justify-self: center;
          width: 46px;
          height: 46px;
          margin-bottom: 2px;
        }
        /* The shared ".dock a" and ".dock a mat-icon" rules (0,2,0 and 0,2,1)
           outrank the single-class rules above and below them. That padding,
           pill radius and 22px icon were showing through on this slot: the
           glyph sat 2px below the circle's centre and 12px off its sides.
           Re-stating the overrides with the same or higher specificity keeps
           the plus centred and the circle round on every screen size. */
        .dock a.dock-add {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0;
          gap: 0;
          border-radius: 50%;
          background: var(--fd-pine);
          color: var(--fd-on-pine);
          line-height: 1;
        }
        .dock a.dock-add mat-icon {
          display: block;
          font-size: 26px;
          width: 26px;
          height: 26px;
          line-height: 1;
        }
        .dock-more {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 3px;
          padding: 7px 2px 5px;
          border: 0;
          border-radius: 10px;
          background: transparent;
          color: var(--fd-ink-soft);
          font: inherit;
          font-size: 0.64rem;
          font-weight: 500;
          cursor: pointer;
        }
        .dock-more mat-icon {
          font-size: 22px;
          width: 22px;
          height: 22px;
        }

        /* More sheet */
        .sheet-scrim {
          position: fixed;
          inset: 0;
          z-index: 30;
          display: block;
          background: color-mix(in srgb, var(--fd-pine-deep) 42%, transparent);
        }
        .sheet {
          position: fixed;
          left: 0;
          right: 0;
          bottom: 0;
          z-index: 31;
          display: grid;
          gap: 10px;
          padding: 8px 14px calc(16px + env(safe-area-inset-bottom));
          border-top-left-radius: 18px;
          border-top-right-radius: 18px;
          background: var(--fd-surface);
          box-shadow: 0 -18px 48px color-mix(in srgb, var(--fd-pine-deep) 26%, transparent);
        }
        .sheet-grip {
          justify-self: center;
          width: 38px;
          height: 4px;
          border-radius: 999px;
          background: var(--fd-line-strong);
        }
        .sheet-list {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 2px;
        }
        .sheet-list a,
        .sheet-actions button {
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 11px 10px;
          border: 0;
          border-radius: 10px;
          background: transparent;
          color: var(--fd-ink);
          font: inherit;
          font-size: 0.88rem;
          text-align: left;
          text-decoration: none;
          cursor: pointer;
        }
        .sheet-list a.active {
          background: var(--fd-surface-2);
          font-weight: 600;
        }
        .sheet-list mat-icon,
        .sheet-actions mat-icon {
          font-size: 19px;
          width: 19px;
          height: 19px;
          color: var(--fd-ink-soft);
        }
        .sheet-actions {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 2px;
          padding-top: 6px;
          border-top: 1px solid var(--fd-line);
        }
        .topbar {
          padding: 10px 14px;
        }
        .topbar .brand img {
          height: 28px;
        }
      }

      /* Under 360px the longest title and a long action label cannot share
         one line without clipping the title ("Subscriptio..."). Let the
         action drop below the title, keeping whole words. */
      @media (max-width: 359px) {
        .page-head {
          flex-wrap: wrap;
          row-gap: 10px;
        }
        .page-head h1 {
          flex-basis: 100%;
        }
      }
    `,
  ],
})
export class Shell implements OnDestroy {
  private readonly router = inject(Router);

  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  readonly actions = inject(PageActions);
  private readonly feedback = inject(Feedback);
  private readonly users = inject(UsersApi);
  private readonly destroyRef = inject(DestroyRef);
  readonly user = this.auth.user;

  /** The sidebar picture as a local object URL, or null for the initials. */
  readonly avatarUrl = signal<string | null>(null);

  /** First letters of the display name, e.g. "Demo User" -> "DU". */
  readonly initials = computed(() => {
    const name = this.user()?.displayName?.trim();
    if (!name) {
      return '?';
    }
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  });

  constructor() {
    // The picture can appear or disappear from Settings without a reload:
    // the auth user's avatarUrl is the single source of truth.
    effect(() => {
      const hasAvatar = this.user()?.avatarUrl != null;
      if (!hasAvatar) {
        this.revokeAvatar();
        this.avatarUrl.set(null);
        return;
      }
      this.users
        .avatarBlobUrl()
        .then((url) => {
          this.revokeAvatar();
          this.avatarUrl.set(url);
        })
        .catch(() => {
          // An undeliverable picture degrades to the initials.
          this.avatarUrl.set(null);
        });
    });
  }

  ngOnDestroy(): void {
    this.revokeAvatar();
  }

  private revokeAvatar(): void {
    const current = this.avatarUrl();
    if (current) {
      URL.revokeObjectURL(current);
    }
  }

  readonly groups: NavGroup[] = [
    {
      label: null,
      items: [{ path: '/', label: 'Overview', icon: 'space_dashboard', exact: true }],
    },
    {
      label: 'Money',
      items: [
        { path: '/transactions', label: 'Transactions', short: 'Ledger', icon: 'receipt_long', exact: false },
        { path: '/accounts', label: 'Accounts', icon: 'account_balance_wallet', exact: false },
        { path: '/budgets', label: 'Budgets', icon: 'pie_chart', exact: false },
        { path: '/recurring', label: 'Recurring', icon: 'autorenew', exact: false },
        { path: '/subscriptions', label: 'Subscriptions', short: 'Subs', icon: 'subscriptions', exact: false },
      ],
    },
    {
      label: 'Growth',
      items: [
        { path: '/investments', label: 'Investments', short: 'Invest', icon: 'trending_up', exact: false },
        { path: '/goals', label: 'Goals', icon: 'flag', exact: false },
      ],
    },
    {
      label: 'Tools',
      items: [
        { path: '/currencies', label: 'Currencies', short: 'Rates', icon: 'currency_exchange', exact: false },
      ],
    },
  ];

  readonly flatNav: NavItem[] = this.groups.flatMap((g) => g.items);
  /** Five slots on a phone: the four places people go, plus More. */
  readonly dockSlots: NavItem[] = [
    { path: '/', label: 'Overview', icon: 'space_dashboard', exact: true },
    { path: '/transactions', label: 'Ledger', icon: 'receipt_long', exact: false },
    { path: '/transactions', label: 'Add', icon: 'add', exact: false, add: true },
    { path: '/budgets', label: 'Budgets', icon: 'pie_chart', exact: false },
  ];
  /** Everything the old dock tried to show at once. */
  readonly moreItems: NavItem[] = [
    { path: '/accounts', label: 'Accounts', icon: 'account_balance_wallet', exact: false },
    { path: '/recurring', label: 'Recurring', icon: 'autorenew', exact: false },
    { path: '/subscriptions', label: 'Subscriptions', icon: 'subscriptions', exact: false },
    { path: '/investments', label: 'Investments', icon: 'trending_up', exact: false },
    { path: '/goals', label: 'Goals', icon: 'flag', exact: false },
    { path: '/currencies', label: 'Currencies', icon: 'currency_exchange', exact: false },
  ];

  readonly moreOpen = signal(false);
  readonly section = signal('Overview');

  /** One plain-language line under the page title, permanent on every screen. */
  private readonly purposes: Record<string, string> = {
    Overview: 'Your whole money picture at a glance.',
    Transactions: 'Every rupiah in and out, in one list.',
    Accounts: 'Where your money lives.',
    Budgets: 'A monthly limit per category.',
    Recurring: 'Bills that repeat, tracked for you.',
    Subscriptions: 'Renewals to watch.',
    Investments: 'What you hold beyond cash.',
    Goals: 'Save toward a target.',
    Currencies: "Today's exchange rates.",
  };

  readonly purpose = computed(() => this.purposes[this.section()] ?? '');

  ngOnInit(): void {
    this.section.set(this.sectionFor(this.router.url));
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef))
      .subscribe((e) => {
        this.section.set(this.sectionFor(e.urlAfterRedirects));
        // A row taken off the screen by an undo offer is only deleted once
        // that offer expires. Leaving the page now would strand it, so the
        // delete is sent on the way out.
        this.feedback.flush();
      });
  }

  private sectionFor(url: string): string {
    const path = url.split(/[?#]/)[0];
    for (const item of this.flatNav) {
      if (item.exact ? path === item.path : path === item.path || path.startsWith(item.path + '/')) {
        return item.label;
      }
    }
    return 'Overview';
  }

  closeAndLogout(): void {
    this.closeMore();
    this.auth.logout();
  }

  /**
   * The sheet says `aria-modal`, so it has to behave like a dialog: move focus
   * into it, keep Tab inside, and hand focus back to the button that opened it.
   */
  openMore(): void {
    this.moreOpen.set(true);
    setTimeout(() => {
      const sheet = document.getElementById('more-sheet');
      const first = sheet?.querySelector<HTMLElement>('a, button');
      first?.focus();
    }, 40);
  }

  closeMore(): void {
    if (!this.moreOpen()) {
      return;
    }
    this.moreOpen.set(false);
    const trigger = document.querySelector<HTMLElement>('.dock-more');
    trigger?.focus();
  }

  /** Tab cycles inside the open sheet instead of walking into the page behind. */
  // Plain `keydown`, not `keydown.tab`: Angular's key binding requires the
  // listed modifiers to match exactly, so `keydown.tab` never fires for
  // Shift+Tab and the reverse wrap with it. The key is checked here instead.
  @HostListener('document:keydown', ['$event'])
  onTab(event: Event): void {
    const key = event as KeyboardEvent;
    if (key.key !== 'Tab') {
      return;
    }
    const shift = key.shiftKey;
    if (!this.moreOpen()) {
      return;
    }
    const sheet = document.getElementById('more-sheet');
    if (!sheet) {
      return;
    }
    const stops = Array.from(
      sheet.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
    );
    if (stops.length === 0) {
      return;
    }
    const first = stops[0];
    const last = stops[stops.length - 1];
    const active = document.activeElement;
    const inside = active instanceof Node && sheet.contains(active);
    if (shift && (active === first || !inside)) {
      event.preventDefault();
      last.focus();
    } else if (!shift && (active === last || !inside)) {
      event.preventDefault();
      first.focus();
    }
  }

  /** A modal sheet has to answer Escape; the scrim alone is mouse-only. */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeMore();
  }
}

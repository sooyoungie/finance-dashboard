import { Component, computed, inject, signal } from '@angular/core';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/auth/auth.service';
import { ThemeService } from '../../core/theme/theme.service';

interface NavItem {
  path: string;
  label: string;
  short?: string;
  icon: string;
  exact: boolean;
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
          <span>finance</span><b>.</b>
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
            <span class="avatar" aria-hidden="true">{{ initials() }}</span>
            <div class="who-text">
              <strong>{{ user()?.displayName || 'You' }}</strong>
              <small>{{ user()?.email }}</small>
            </div>
          </div>
          <div class="foot-actions">
            <button
              mat-icon-button
              (click)="theme.toggle()"
              aria-label="Toggle color theme"
            >
              <mat-icon>{{
                theme.theme() === 'dark' ? 'light_mode' : 'dark_mode'
              }}</mat-icon>
            </button>
            <button mat-icon-button (click)="auth.logout()" aria-label="Log out">
              <mat-icon>logout</mat-icon>
            </button>
          </div>
        </div>
      </aside>

      <div class="main">
        <header class="topbar">
          <a class="brand" routerLink="/"><span>finance</span><b>.</b></a>
          <div class="topbar-actions">
            <button
              mat-icon-button
              (click)="theme.toggle()"
              aria-label="Toggle color theme"
            >
              <mat-icon>{{
                theme.theme() === 'dark' ? 'light_mode' : 'dark_mode'
              }}</mat-icon>
            </button>
            <button mat-icon-button (click)="auth.logout()" aria-label="Log out">
              <mat-icon>logout</mat-icon>
            </button>
          </div>
        </header>

        <main class="content">
          <header class="page-head">
            <h1>{{ section() }}</h1>
            <span class="rule" aria-hidden="true"></span>
          </header>
          <router-outlet />
        </main>

        <nav class="dock">
          @for (item of flatNav; track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="active"
              [routerLinkActiveOptions]="{ exact: item.exact }"
            >
              <mat-icon>{{ item.icon }}</mat-icon>
              <span>{{ item.short || item.label }}</span>
            </a>
          }
        </nav>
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
        font-family: var(--fd-font-display);
        font-size: 1.55rem;
        font-weight: 600;
        letter-spacing: -0.04em;
        line-height: 1;
        text-decoration: none;
        color: var(--fd-on-pine);
      }
      .brand b {
        color: var(--fd-marigold);
        font-weight: inherit;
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
        display: grid;
        place-items: center;
        width: 30px;
        height: 30px;
        border-radius: 50%;
        background: var(--fd-marigold);
        color: #241a05;
        font-size: 0.78rem;
        font-weight: 700;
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
        align-items: baseline;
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
          color: var(--fd-ink);
          padding: 0;
          font-size: 1.35rem;
        }
        .topbar-actions {
          display: flex;
          gap: 2px;
        }
        .content {
          padding: 18px 14px 104px;
        }
        .page-head {
          margin-bottom: 16px;
          gap: 12px;
        }
        .page-head h1 {
          font-size: 1.65rem;
          letter-spacing: -0.03em;
        }
        .dock {
          position: fixed;
          left: 0;
          right: 0;
          bottom: 0;
          z-index: 20;
          display: flex;
          gap: 4px;
          padding: 6px 10px calc(8px + env(safe-area-inset-bottom));
          background: var(--fd-surface);
          border-top: 1px solid var(--fd-line);
          overflow-x: auto;
          scrollbar-width: none;
        }
        .dock::-webkit-scrollbar {
          display: none;
        }
        .dock a {
          flex: 0 0 auto;
          min-width: 62px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 3px;
          padding: 7px 9px 5px;
          border-radius: 10px;
          font-size: 0.62rem;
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
        .topbar {
          padding: 10px 14px;
        }
        .topbar .brand {
          font-size: 1.3rem;
        }
      }
    `,
  ],
})
export class Shell {
  private readonly router = inject(Router);

  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  readonly user = this.auth.user;

  readonly initials = computed(() => {
    const u = this.user();
    const source = u?.displayName?.trim() || u?.email || '?';
    return source.slice(0, 1).toUpperCase();
  });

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
  readonly section = signal('Overview');

  constructor() {
    this.section.set(this.sectionFor(this.router.url));
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => this.section.set(this.sectionFor(e.urlAfterRedirects)));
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
}

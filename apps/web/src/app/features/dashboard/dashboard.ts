import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import type { EChartsCoreOption } from 'echarts/core';
import { AccountsApi } from '../../core/api/accounts.api';
import { BudgetsApi } from '../../core/api/budgets.api';
import { GoalsApi } from '../../core/api/goals.api';
import {
  Account,
  Budget,
  CashflowPoint,
  CategoryTotal,
  Forecast,
  Goal,
  Insights,
  Subscription,
  Summary,
  Transaction,
} from '../../core/api/api.models';
import { SubscriptionsApi } from '../../core/api/subscriptions.api';
import { PageActions } from '../../core/page-actions';
import { Onboarding } from '../../core/onboarding';
import { ReportsApi } from '../../core/api/reports.api';
import { TransactionsApi } from '../../core/api/transactions.api';
import { ThemeService } from '../../core/theme/theme.service';
import { CurrencyMinorPipe } from '../../shared/currency-minor.pipe';
import { PageState } from '../../shared/page-state';
import { SetupChecklist } from '../../shared/setup-checklist';
import { FirstHint } from '../../shared/first-hint';
import {
  ACCOUNT_BRANDS,
  AccountBrand,
  accountBrand,
  accountInitials,
} from '../../shared/account-brand';

/**
 * ECharts is a large module (bar, line, pie plus canvas renderer). Keeping the
 * import here means the browser fetches and evaluates it only once a chart is
 * actually about to be drawn, after the headline and hero have painted.
 */
const loadCharts = () => import('./dashboard-charts');

/** Finds the bundled brand for an account's saved logo key, if any. */
function accountBrandByKey(key: string): AccountBrand | null {
  return ACCOUNT_BRANDS.find((brand) => brand.key === key) ?? null;
}

/** Two-letter mark for providers the catalog does not know. */
function initialsFor(name: string): string {
  return accountInitials(name);
}

interface ChartPalette {
  ink: string;
  soft: string;
  line: string;
  pine: string;
  sage: string;
  marigold: string;
  brick: string;
  paper: string;
  font: string;
}

const LIGHT_CHART: ChartPalette = {
  ink: '#1d241d',
  soft: '#5f665c',
  line: '#d9d4c6',
  pine: '#17382a',
  sage: '#8fb59a',
  marigold: '#d9a441',
  brick: '#a6432f',
  paper: '#fbf9f3',
  font: 'Instrument Sans, sans-serif',
};

const DARK_CHART: ChartPalette = {
  ink: '#e9e6d8',
  soft: '#a2aa9e',
  line: '#2b332a',
  pine: '#a8cdb2',
  sage: '#9fc9ac',
  marigold: '#e6b45c',
  brick: '#e07a5f',
  paper: '#161b15',
  font: 'Instrument Sans, sans-serif',
};

@Component({
  selector: 'app-dashboard',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    MatCardModule,
    MatIconModule,
    NgxEchartsDirective,
    CurrencyMinorPipe,
    PageState,
    SetupChecklist,
    FirstHint,
  ],
  template: `
    @if (broke()) {
      <fd-page-state
        kind="error"
        title="Overview did not load"
        message="None of the report servers answered, so there is nothing to show. Your numbers have not changed."
        (retry)="load()"
      />
    } @else {
      @if (noAccounts()) {
        <section class="answer">
          <div class="answer-left" style="grid-column: 1 / -1">
            <strong class="answer-value">Your starting balance</strong>
            <span class="answer-sub">Start with a bank account, an e-wallet or cash. A zero balance is fine.</span>
            @if (onboarding.state().dismissed) {
              <a class="account-more" routerLink="/accounts" [queryParams]="{ add: 1 }">Add an account</a>
            }
          </div>
        </section>
      } @else {
      <section class="answer">
        <div class="answer-left">
          @if (loading().accounts) {
            <strong class="answer-value answer-skeleton" aria-hidden="true"></strong>
            <span class="answer-sub answer-sub-skeleton" aria-hidden="true"></span>
            <span class="answer-accounts answer-accounts-skeleton" aria-hidden="true">
              @for (row of placeholderRows; track row) {
                <i class="account-bar"></i>
              }
            </span>
          } @else if (failed.accounts && accounts().length === 0) {
            <strong class="answer-value answer-error">
              <mat-icon aria-hidden="true">cloud_off</mat-icon>
              Couldn't load
            </strong>
            <span class="answer-sub">Your balance is unknown, not zero.</span>
            <button class="retry-link" type="button" (click)="load()">Try again</button>
          } @else if (failed.accounts) {
            <strong class="answer-value stale" title="Could not refresh your accounts">
              {{ totalBalance() | currencyMinor }}
            </strong>
            <span class="answer-sub stale-note"
              >Could not refresh, showing your last known total.</span
            >
            <button class="retry-link" type="button" (click)="load()">Try again</button>
          } @else {
            <strong class="answer-value" [class.negative]="totalBalance() < 0">
              {{ totalBalance() | currencyMinor }}
            </strong>
            <span class="answer-sub">
              @if (accounts().length === 1) {
                <a class="account-more" routerLink="/transactions" [queryParams]="{ accountId: accounts()[0].id }">
                  {{ accounts()[0].name }} · View activity
                </a>
              } @else {
                Across {{ accounts().length }} accounts
              }
            </span>
          }
          @if (!loading().accounts && !failed.accounts && accounts().length > 1) {
            <!-- A stacked preview: the first three accounts as rows, the rest
                 behind a link. Every account is still one row on /accounts. -->
            <div class="answer-accounts">
              @for (account of previewAccounts(); track account.id) {
                <a class="account-line" routerLink="/transactions" [queryParams]="{ accountId: account.id }">
                  <span class="account-mark" [style.background]="brandOf(account)?.color || 'transparent'">
                    @if (brandOf(account); as brand) {
                      <img [src]="brand.logo" [alt]="''" loading="lazy" />
                    } @else {
                      {{ accountInitials(account.name) }}
                    }
                  </span>
                  <span class="account-name">{{ account.name }}</span>
                  <span class="account-amount" [class.negative]="num(account.balanceMinor) < 0">
                    {{ num(account.balanceMinor) | currencyMinor }}
                  </span>
                </a>
              }
              @if (hiddenAccountCount() > 0) {
                <a class="account-more" routerLink="/accounts">
                  {{ hiddenAccountCount() }} more account{{ hiddenAccountCount() === 1 ? '' : 's' }}
                </a>
              } @else {
                <a class="account-more" routerLink="/accounts">All accounts</a>
              }
            </div>
          }
        </div>
        <dl class="answer-right">
          <div class="flow-row">
            <dt>Income this month</dt>
            <dd class="up">
              @if (loading().summary) {
                <span class="stat-skeleton" aria-hidden="true"></span>
              } @else if (failed.summary) {
                <span class="stale-note" title="Could not refresh this month">stale</span>
              } @else {
                {{ num(summary()?.incomeMinor) > 0 ? '+' : ''
                }}{{ summary()?.incomeMinor | currencyMinor }}
              }
            </dd>
          </div>
          <div class="flow-row">
            <dt>Expenses this month</dt>
            <dd [class.down]="num(summary()?.expenseMinor) > 0">
              @if (loading().summary) {
                <span class="stat-skeleton" aria-hidden="true"></span>
              } @else if (failed.summary) {
                <span class="stale-note" title="Could not refresh this month">stale</span>
              } @else {
                {{ num(summary()?.expenseMinor) > 0 ? '-' : '' }}{{ summary()?.expenseMinor | currencyMinor }}
              }
            </dd>
          </div>
          <div class="flow-row">
            <dt>Net</dt>
            <dd [class.down]="num(summary()?.netMinor) < 0">
              @if (loading().summary) {
                <span class="stat-skeleton" aria-hidden="true"></span>
              } @else if (failed.summary) {
                <span class="stale-note" title="Could not refresh this month">stale</span>
              } @else {
                {{ num(summary()?.netMinor) > 0 ? '+' : ''
                }}{{ summary()?.netMinor | currencyMinor }}
              }
            </dd>
          </div>
        </dl>
      </section>
      }
    }

    @if (!broke() && recent().length === 1 && !failed.recent && !loading().recent) {
      <ng-container [ngTemplateOutlet]="activity" />
    }
    @if (!onboarding.state().dismissed && !onboarding.hasHint('overview')) {
      <fd-first-hint (ack)="onboarding.markHint('overview')">
        Setup saves your progress. You can hide the checklist at any time.
      </fd-first-hint>
    }
    @if (insights()?.monthOverMonth?.expenseChangePct != null) {
      <p class="lede" [class.lede-hidden]="ledeHidden()">{{ headline() }}</p>
    }

    @if (!onboarding.state().dismissed && !broke()) {
      <fd-setup-checklist
        [accounts]="accounts()"
        [transactions]="recent() ?? []"
        [budgets]="budgets()"
        [goals]="goals()"
        [accountUnknown]="loading().accounts || failed.accounts"
        [activityUnknown]="loading().recent || failed.recent"
        [planUnknown]="loading().budgets || failed.budgets || loading().goals || failed.goals"
        [subscriptionUnknown]="loading().subscriptions || failed.subscriptions"
        [subscriptions]="subscriptions()"
        (dismiss)="onboarding.dismiss()"
      />
    }

    @if (!broke() && (!noAccounts() || spendCategories().length || agenda().length ||
      recent().length || watchedBudgets().length || failed.subscriptions || failed.recent || failed.budgets)) {
    <div class="cols">
      <mat-card class="attention-card">
        <mat-card-header>
          <mat-card-title>Needs a look</mat-card-title>
          <mat-card-subtitle>
            {{ attentionSubtitle() }}
          </mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (attentionPending()) {
            <div class="loading-slot slot-attention">
              <fd-page-state kind="loading" title="Checking what needs you" rows="84,72,88" />
            </div>
          } @else {
            <ul class="attention">
              @for (b of watchedBudgets(); track b.id) {
                <li>
                  <span class="mark" [class.warn]="b.percentUsed >= 90">!</span>
                  <div>
                    {{ b.categoryName }} budget is {{ b.percentUsed }}% used
                    <small>
                      {{ b.spentMinor | currencyMinor }} of {{ b.limitMinor | currencyMinor }},
                      {{ daysLeftInMonth() }} days left in the month
                    </small>
                  </div>
                  <b>{{ b.remainingMinor | currencyMinor }} left</b>
                </li>
              }
              @for (s of upcomingBills(); track s.id) {
                <li>
                  <span class="mark info" aria-hidden="true">&#8226;</span>
                  <div>
                    {{ s.name }} charges
                    {{ s.daysUntil === 0 ? 'today' : s.daysUntil === 1 ? 'tomorrow' : 'in ' + s.daysUntil + ' days' }}
                    <small
                      >{{ s.nextPaymentOn | date: 'mediumDate' }} from
                      {{ s.accountName || 'your account' }}</small
                    >
                  </div>
                  <b>{{ s.amountMinor | currencyMinor }}</b>
                </li>
              }
              @for (a of overdrawn(); track a.id) {
                <li>
                  <span class="mark warn">!</span>
                  <div>
                    {{ a.name }} is overdrawn
                    <small>Top it up before the next payment leaves the account</small>
                  </div>
                  <b>{{ a.balanceMinor | currencyMinor }}</b>
                </li>
              }
              @if (needsLook() === 0) {
                <li class="quiet">
                  <span class="mark info">&#10003;</span>
                  <div>All budgets healthy, nothing due this week</div>
                </li>
              }
              @if (failed.accounts || failed.budgets || failed.subscriptions) {
                <li class="quiet incomplete">
                  <span class="mark info">?</span>
                  <div>
                    This list may be incomplete
                    <small>
                      {{ failed.budgets ? 'Budgets' : ''
                      }}{{ failed.budgets && (failed.accounts || failed.subscriptions) ? ', ' : ''
                      }}{{ failed.accounts ? 'accounts' : ''
                      }}{{ failed.accounts && failed.subscriptions ? ' and ' : ''
                      }}{{ failed.subscriptions ? 'bills' : '' }} did not load.
                    </small>
                  </div>
                  <button class="retry-link inline" type="button" (click)="load()">
                    Try again
                  </button>
                </li>
              }
            </ul>
          }
        </mat-card-content>
      </mat-card>

      <mat-card>
        <mat-card-header>
          <mat-card-title>Bills this week</mat-card-title>
          <mat-card-subtitle>Next 7 days</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (loading().subscriptions) {
            <div class="loading-slot slot-agenda">
              <fd-page-state kind="loading" title="Loading bills" rows="72,72,72" />
            </div>
          } @else if (failed.subscriptions) {
            <fd-page-state
              kind="error"
              title="Bills did not load"
              message="The bill server did not answer. Nothing was charged."
              (retry)="load()"
            />
          } @else if (agenda().length) {
            <div class="days" role="group" aria-label="Filter bills by due date">
              <button type="button" [attr.aria-pressed]="!billDay()" (click)="billDay.set('')">All</button>
              @for (date of billDates(); track date) {
                <button type="button" [attr.aria-pressed]="billDay() === date" (click)="billDay.set(date)">
                  {{ date | date: 'd MMM' }}
                </button>
              }
            </div>
            <ul class="agenda">
              @for (s of visibleBills(); track s.id) {
                <li>
                  <a routerLink="/transactions" [queryParams]="{
                    type: 'expense', accountId: s.accountId, categoryId: s.categoryId,
                    q: s.accountId || s.categoryId ? null : s.name
                  }" [attr.aria-label]="'View related expenses for ' + s.name">
                  <span class="agenda-date">
                    {{ s.nextPaymentOn | date: 'd MMM' }}
                    <small>{{ s.daysUntil === 0 ? 'today' : 'in ' + s.daysUntil + 'd' }}</small>
                  </span>
                  <div class="agenda-main">
                    <strong>{{ s.name }}</strong>
                    <small>{{ s.accountName || 'No account yet' }}</small>
                  </div>
                  <b>{{ s.amountMinor | currencyMinor: s.currency }}</b>
                  </a>
                </li>
              }
            </ul>
            <a class="view-all" routerLink="/subscriptions">All subscriptions</a>
          } @else {
            <p class="muted">No bills due in the next 7 days.</p>
          }
        </mat-card-content>
      </mat-card>
    </div>

    <section class="grid">
      <mat-card>
        <mat-card-header>
          <mat-card-title>Spending by category</mat-card-title>
          <mat-card-subtitle>This month, open a row to see its ledger</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (loading().categories) {
            <div class="loading-slot slot-chart">
              <fd-page-state kind="loading" title="Loading categories" rows="72,96,60" />
            </div>
          } @else if (failed.categories) {
            <fd-page-state kind="error" title="Spending did not load" (retry)="load()" />
          } @else if (spendCategories().length >= 2) {
            <div echarts [options]="pieOption()" class="chart"></div>
            <ul class="cat-rows">
              @for (c of spendCategories(); track c.categoryId) {
                <li>
                  <a [routerLink]="['/transactions']" [queryParams]="{ categoryId: c.categoryId, type: 'expense', from: monthRange.from, to: monthRange.to }">
                    <span class="dot" [style.background]="c.color || 'var(--fd-line-strong)'"></span>
                    <strong>{{ c.categoryName }}</strong>
                    <span class="cat-total">{{ c.totalMinor | currencyMinor }}</span>
                  </a>
                </li>
              }
            </ul>
          } @else if (spendCategories().length) {
            <ul class="cat-rows">
              @for (c of spendCategories(); track c.categoryId) {
                <li>
                  <a [routerLink]="['/transactions']" [queryParams]="{ categoryId: c.categoryId, type: 'expense', from: monthRange.from, to: monthRange.to }">
                    <span class="dot" [style.background]="c.color || 'var(--fd-line-strong)'"></span>
                    <strong>{{ c.categoryName }}</strong>
                    <span class="cat-total">{{ c.totalMinor | currencyMinor }}</span>
                  </a>
                </li>
              }
            </ul>
            <p class="muted">The ring appears once two categories have spending.</p>
          } @else {
            <p class="muted">No expenses recorded this month.</p>
          }
        </mat-card-content>
      </mat-card>

      <mat-card>
        <mat-card-header>
          <mat-card-title>Insights</mat-card-title>
          <mat-card-subtitle>Compared with last month</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (loading().insights) {
            <div class="loading-slot slot-insights">
              <fd-page-state kind="loading" title="Loading insights" rows="60,88,72" />
            </div>
          } @else if (failed.insights) {
            <fd-page-state kind="error" title="Insights did not load" (retry)="load()" />
          } @else {
            <div class="deltas">
              <div class="delta">
                <span>Expenses</span>
                <strong [class.alert]="(insights()?.monthOverMonth?.expenseChangePct ?? 0) > 0">
                  {{ delta(insights()?.monthOverMonth?.expenseChangePct) }}
                </strong>
              </div>
              <div class="delta">
                <span>Income</span>
                <strong [class.alert]="(insights()?.monthOverMonth?.incomeChangePct ?? 0) < 0">
                  {{ delta(insights()?.monthOverMonth?.incomeChangePct) }}
                </strong>
              </div>
            </div>

            @if (insights()?.topCategory; as top) {
              <p class="top-cat">
                Top category
                <strong>{{ top.categoryName }}</strong>
                <span>{{ top.currentMinor | currencyMinor }}</span>
              </p>
            }

            @if (insights()?.unusualCategories?.length) {
              <p class="label">Higher than usual</p>
              <ul class="unusual">
                @for (item of insights()!.unusualCategories; track item.categoryId) {
                  <li>
                    <span class="dot" [style.background]="item.color || '#90a4ae'"></span>
                    <strong>{{ item.categoryName }}</strong>
                    <span class="meta">
                      {{ item.currentMinor | currencyMinor }} vs usual
                      {{ item.averageMinor | currencyMinor }} (+{{ item.changePct }}%)
                    </span>
                  </li>
                }
              </ul>
            } @else {
              <p class="muted">No unusual spending this month.</p>
            }
          }
        </mat-card-content>
      </mat-card>

      <mat-card class="wide">
        <mat-card-header>
          <mat-card-title>Balance forecast</mat-card-title>
          <mat-card-subtitle>
            @if (!loading().forecast && !failed.forecast && forecast(); as f) {
              Next 6 months at {{ f.averageMonthlyNetMinor | currencyMinor }} / month net
            } @else {
              Six month projection
            }
          </mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (loading().forecast) {
            <div class="loading-slot slot-chart">
              <fd-page-state kind="loading" title="Loading forecast" rows="100,92,84,92" />
            </div>
          } @else if (failed.forecast) {
            <fd-page-state kind="error" title="Forecast did not load" (retry)="load()" />
          } @else if (forecast()?.months?.length) {
            <div echarts [options]="forecastOption()" class="chart"></div>
          } @else {
            <p class="muted">Add a few months of transactions and the projection appears here.</p>
          }
        </mat-card-content>
      </mat-card>
    </section>

    <mat-card class="wide">
      <mat-card-header>
        <mat-card-title>Six month cashflow</mat-card-title>
        <mat-card-subtitle>Where the money moved</mat-card-subtitle>
      </mat-card-header>
      <mat-card-content>
        @if (loading().cashflow) {
          <div class="loading-slot slot-chart">
            <fd-page-state kind="loading" title="Loading cashflow" rows="100,88,94,76" />
          </div>
        } @else if (failed.cashflow) {
          <fd-page-state
            kind="error"
            title="Cashflow did not load"
            message="The report server did not answer, so no chart is drawn from missing data."
            (retry)="load()"
          />
        } @else {
          @if (cashflow().some(hasFlow)) {
            <div echarts [options]="barOption()" class="chart"></div>
          } @else {
            <p class="muted">Record income or an expense to see your cashflow.</p>
          }
        }
      </mat-card-content>
    </mat-card>

    @if (recent().length !== 1 || failed.recent || loading().recent) {
      <ng-container [ngTemplateOutlet]="activity" />
    }
    }
    <ng-template #activity>
    <mat-card>
      <mat-card-header class="recent-head">
        <mat-card-title>Recent transactions</mat-card-title>
        <a class="view-all" routerLink="/transactions">View all</a>
      </mat-card-header>
      <mat-card-content>
        <ul class="recent">
          @if (loading().recent) {
            <li class="state-row">
              <div class="loading-slot slot-recent">
                <fd-page-state kind="loading" title="Loading recent activity" rows="80,70,88" />
              </div>
            </li>
          } @else if (failed.recent) {
            <li class="state-row">
              <fd-page-state kind="error" title="Recent activity did not load" (retry)="load()" />
            </li>
          } @else {
            @for (tx of recent(); track tx.id) {
              <li>
                <span
                  class="tx-dot"
                  [style.background]="tx.category?.color || 'var(--fd-line-strong)'"
                ></span>
                <div class="tx-main">
                  <strong>{{
                    tx.note || tx.category?.name || (tx.type === 'transfer' ? 'Transfer' : 'Uncategorized')
                  }}</strong>
                  <span class="meta">
                    {{ tx.occurredOn | date: 'mediumDate' }} &#183; {{ tx.account.name }}
                  </span>
                </div>
                <span
                  class="amount"
                  [class.income]="tx.type === 'income'"
                  [class.expense]="tx.type === 'expense'"
                >
                  {{ tx.type === 'expense' ? '-' : tx.type === 'income' ? '+' : ''
                  }}{{ tx.amountMinor | currencyMinor }}
                </span>
              </li>
            } @empty {
              <li class="muted">Nothing yet. Add a transaction to see it here.</li>
            }
          }
        </ul>
      </mat-card-content>
    </mat-card>
    </ng-template>
  `,
  // The chart runtime is a function returning an import(): ngx-echarts awaits
  // it before calling init, so nothing from ECharts sits in this chunk.
  providers: [provideEchartsCore({ echarts: loadCharts })],
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        gap: 24px;
      }

      /* The checklist card is optional content above the first row. Reserving
         its height keeps the answer panel from jumping when the card appears
         or is hidden; 168px matches its measured desktop height. */
      fd-setup-checklist {
        min-height: 168px;
      }

      /* Answer panel: one pine surface that answers "how much is mine" */
      .lede {
        margin: 0;
        max-width: 60ch;
        font-size: 0.92rem;
        color: var(--fd-ink-soft);
        line-height: 1.45;
      }
      /* The headline keeps its slot on every screen, so the answer panel
         never jumps when the sentence arrives or wraps to two lines. */
      .lede.lede-hidden {
        visibility: hidden;
      }
      /* Below 600px the sentence usually wraps to two lines; reserve both so
         the answer panel starts at the same height either way. The 550-599px
         band used to be uncovered and was the last measurable shift. */
      @media (max-width: 599px) {
        .lede {
          min-height: 2.9em;
        }
      }
      .answer-error {
        display: flex;
        align-items: center;
        gap: 8px;
        color: var(--fd-marigold);
        font-size: clamp(1.4rem, 3vw, 2rem);
      }
      .answer-error mat-icon {
        font-size: 1.4rem;
        width: 1.4rem;
        height: 1.4rem;
      }
      .answer {
        display: grid;
        grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
        gap: 0;
        border-radius: 20px;
        background: var(--fd-pine);
        color: var(--fd-on-pine);
        overflow: hidden;
      }
      .answer-left {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 30px 32px 28px;
        min-width: 0;
      }
      .answer-label {
        font-size: 0.78rem;
        color: var(--fd-on-pine-soft);
      }
      .answer-value {
        display: block;
        font-family: var(--fd-font-display);
        font-size: clamp(2.2rem, 4vw, 3.2rem);
        font-weight: 600;
        letter-spacing: -0.045em;
        line-height: 1;
        font-variant-numeric: tabular-nums;
        overflow-wrap: anywhere;
      }
      .answer-value.negative {
        color: color-mix(in srgb, var(--fd-on-pine) 72%, var(--fd-brick));
      }
      .answer-sub {
        overflow-wrap: anywhere;
        font-size: 0.8rem;
        color: var(--fd-on-pine-soft);
      }
      .answer-sub-skeleton {
        display: block;
        width: 128px;
        height: 15px;
        border-radius: 5px;
        background: color-mix(in srgb, var(--fd-on-pine) 20%, transparent);
        animation: fd-hero-shimmer 1.4s ease-in-out infinite;
      }
      .answer-accounts {
        margin-top: 12px;
        padding-top: 12px;
        border-top: 1px solid color-mix(in srgb, var(--fd-on-pine) 16%, transparent);
        font-size: 0.76rem;
        color: var(--fd-on-pine-soft);
        font-variant-numeric: tabular-nums;
        line-height: 1.7;
      }
      .account-line {
        color: var(--fd-on-pine);
        text-decoration: none;
        padding: 0 12px;
        min-height: 44px;
        margin-bottom: 4px;
        background: color-mix(in srgb, currentColor 9%, transparent);
        border-radius: 12px;
        display: flex;
        align-items: center;
        gap: 8px;
        white-space: nowrap;
      }
      .account-mark {
        display: inline-grid;
        place-items: center;
        width: 20px;
        height: 20px;
        flex: none;
        border-radius: 6px;
        overflow: hidden;
        color: var(--fd-on-pine);
        font-size: 0.56rem;
        font-weight: 700;
      }
      .account-mark img {
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
      .account-name {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .account-amount {
        margin-left: auto;
        font-weight: 500;
        color: var(--fd-on-pine);
      }
      .account-amount.negative {
        color: color-mix(in srgb, var(--fd-on-pine) 72%, var(--fd-brick));
      }
      .account-more {
        display: inline-block;
        margin-top: 4px;
        color: var(--fd-on-pine);
        font-size: 0.74rem;
        text-decoration: underline;
        text-underline-offset: 2px;
      }
      /* Bars sit in the same line boxes as the real account lines, so the
         skeleton is one line on a desktop and one bar per account on a
         phone. */
      .account-bar {
        display: inline-block;
        vertical-align: middle;
        width: var(--bar, 72px);
        height: 0.72em;
        margin-right: 16px;
        border-radius: 4px;
        background: color-mix(in srgb, var(--fd-on-pine) 20%, transparent);
      }
      .account-bar:nth-child(2) {
        --bar: 60px;
      }
      .account-bar:nth-child(3) {
        --bar: 80px;
      }
      .account-bar:last-child {
        margin-right: 0;
      }
      .answer-skeleton {
        display: block;
        width: min(320px, 74%);
        /* One line of the real balance size, so the placeholder is the same
           height as the number that replaces it at every width. */
        font-size: clamp(2.2rem, 4vw, 3.2rem);
        height: 1em;
        margin: 0;
        border-radius: 8px;
        background: linear-gradient(
          90deg,
          color-mix(in srgb, var(--fd-on-pine) 12%, transparent) 0%,
          color-mix(in srgb, var(--fd-on-pine) 26%, transparent) 50%,
          color-mix(in srgb, var(--fd-on-pine) 12%, transparent) 100%
        );
        background-size: 200% 100%;
        animation: fd-hero-shimmer 1.4s ease-in-out infinite;
      }
      .stat-skeleton {
        display: inline-block;
        /* Sit inside the text line box instead of pushing it taller. */
        vertical-align: text-bottom;
        width: var(--stat, 108px);
        height: 1rem;
        border-radius: 5px;
        background: color-mix(in srgb, var(--fd-on-pine) 20%, transparent);
        animation: fd-hero-shimmer 1.4s ease-in-out infinite;
      }
      /* Each bar is the width of the figure that replaces it (income, expense,
         net), so a flow row wraps at the same width before and after data
         lands. */
      .flow-row:nth-child(1) .stat-skeleton {
        --stat: 118px;
      }
      .flow-row:nth-child(2) .stat-skeleton {
        --stat: 106px;
      }
      @keyframes fd-hero-shimmer {
        0% {
          background-position: 100% 0;
        }
        100% {
          background-position: -100% 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .answer-skeleton,
        .stat-skeleton,
        .answer-sub-skeleton {
          animation: none;
        }
      }
      .answer-right {
        display: grid;
        grid-template-rows: repeat(3, auto);
        align-content: center;
        gap: 0;
        margin: 0;
        padding: 24px 28px;
        border-left: 1px solid color-mix(in srgb, var(--fd-on-pine) 18%, transparent);
      }
      .flow-row {
        display: grid;
        grid-template-columns: 1fr auto;
        align-items: baseline;
        gap: 10px;
        padding: 9px 0;
        border-bottom: 1px solid color-mix(in srgb, var(--fd-on-pine) 14%, transparent);
      }
      .flow-row:last-child {
        border-bottom: 0;
      }
      .flow-row dt {
        font-size: 0.8rem;
        color: var(--fd-on-pine-soft);
      }
      .flow-row dd {
        margin: 0;
        font-family: var(--fd-font-display);
        font-size: 1.02rem;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.01em;
        white-space: nowrap;
      }
      .flow-row dd.up {
        color: var(--fd-on-pine);
      }
      .flow-row dd.down {
        color: color-mix(in srgb, var(--fd-on-pine) 72%, var(--fd-brick));
      }
      .stale {
        opacity: 0.75;
      }
      .stale-note {
        font-size: 0.78rem;
        color: var(--fd-marigold);
      }
      .retry-link {
        align-self: flex-start;
        margin-top: 8px;
        padding: 6px 14px;
        border: 1px solid color-mix(in srgb, var(--fd-on-pine) 40%, transparent);
        border-radius: 999px;
        background: transparent;
        color: var(--fd-on-pine);
        font-size: 0.82rem;
        font-weight: 600;
        cursor: pointer;
      }
      .retry-link.inline {
        align-self: center;
        margin: 0;
        padding: 5px 12px;
        border-color: var(--fd-line-strong);
        color: var(--fd-ink);
        font-size: 0.78rem;
      }
      .attention li.incomplete {
        color: var(--fd-ink);
      }

      /* Two-column band: needs-a-look beside the cashflow strip */
      .cols {
        display: grid;
        grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
        gap: 20px;
        align-items: stretch;
      }

      /* Needs-a-look list */
      .attention {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .attention li {
        display: grid;
        grid-template-columns: 20px minmax(0, 1fr) auto;
        align-items: center;
        gap: 10px;
        padding: 12px 4px;
        border-bottom: 1px solid var(--fd-line);
        font-size: 0.87rem;
      }
      .attention li:last-child {
        border-bottom: 0;
      }
      .attention li.quiet {
        color: var(--fd-ink-soft);
      }
      .attention small {
        display: block;
        margin-top: 2px;
        font-size: 0.76rem;
        color: var(--fd-ink-soft);
      }
      .attention > li > b {
        font-variant-numeric: tabular-nums;
        font-size: 0.86rem;
        font-weight: 600;
        white-space: nowrap;
      }
      .mark {
        display: grid;
        place-items: center;
        width: 18px;
        height: 18px;
        border-radius: 5px;
        font-size: 0.7rem;
        font-weight: 700;
        background: color-mix(in srgb, var(--fd-ink-soft) 16%, transparent);
        color: var(--fd-ink-soft);
      }
      .mark.warn {
        /* A tinted tile with marigold ink, as in the design mock, so marigold
              marks the item without becoming a solid surface. In dark mode the
              tile sits over a dark card, so the glyph itself takes marigold. */
        background: color-mix(in srgb, var(--fd-marigold) 26%, transparent);
        color: #6d4f0e;
      }
      :host-context(html.dark) .mark.warn {
        color: var(--fd-marigold);
      }

      /* Bills this week */
      .agenda {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .days { display: flex; flex-wrap: wrap; gap: 6px; }
      .days button {
        background: var(--fd-surface-2); color: var(--fd-ink); font: inherit;
        font-size: .82rem; border: 0; border-radius: 24px; min-height: 44px; padding: 0 15px; cursor: pointer;
      }
      .days button[aria-pressed=true] { box-shadow: inset 0 0 0 2px var(--fd-marigold); }
      .agenda a {
        color: inherit;
        text-decoration: none;
        display: grid;
        grid-template-columns: 62px minmax(0, 1fr) auto;
        align-items: center;
        gap: 10px;
        padding: 11px 4px;
        border-bottom: 1px solid var(--fd-line);
        font-size: 0.87rem;
      }
      .agenda li:last-child a {
        border-bottom: 0;
      }
      .agenda-date {
        display: flex;
        flex-direction: column;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .agenda-date small {
        font-size: 0.72rem;
        font-weight: 400;
        color: var(--fd-ink-soft);
      }
      .agenda-main {
        overflow-wrap: anywhere;
        min-width: 0;
        display: flex;
        flex-direction: column;
      }
      .agenda-main small {
        font-size: 0.75rem;
        color: var(--fd-ink-soft);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .agenda b {
        font-variant-numeric: tabular-nums;
        font-size: 0.86rem;
        font-weight: 600;
        white-space: nowrap;
      }

      /* The older grid: charts and the recent list */
      .grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 20px;
      }
      /* Each card here carries its own loading or error state, so it stays in
         its own cell. The global span-all rule is for pages that show one
         state in place of the whole grid; left to apply, it lined the cards
         up single file while loading and snapped them back into columns as
         each answer landed. */
      .grid > mat-card:has(fd-page-state):not(.wide) {
        grid-column: auto;
      }
      .wide {
        grid-column: span 2;
      }
      .chart {
        overflow: hidden;
        height: 250px;
      }
      /* Loading bodies keep the height of the content that replaces them, so
         the band and the cards below it never move when data lands. Heights
         are the measured loaded bodies at each breakpoint. */
      .slot-attention {
        min-height: 117px;
      }
      .slot-chart {
        min-height: 250px;
      }
      .slot-insights {
        min-height: 128px;
      }
      .slot-recent {
        min-height: 279px;
      }
      @media (max-width: 780px) {
        .slot-chart {
          min-height: 210px;
        }
        .slot-insights {
          min-height: 139px;
        }
        .slot-recent {
          min-height: 299px;
        }
      }
      @media (max-width: 499px) {
        .slot-attention {
          min-height: 132px;
        }
      }
      /* The attention list grows taller as the card narrows and the budget
         and subscription lines wrap; these are the measured loaded heights. */
      @media (max-width: 357px) {
        .slot-attention {
          min-height: 147px;
        }
      }
      @media (max-width: 332px) {
        .slot-attention {
          min-height: 164px;
        }
      }
      @media (max-width: 326px) {
        .slot-attention {
          min-height: 181px;
        }
      }
      @media (max-width: 316px) {
        .slot-attention {
          min-height: 196px;
        }
      }
      @media (max-width: 305px) {
        .slot-attention {
          min-height: 211px;
        }
      }

      /* Insights */
      .deltas {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
        margin-bottom: 16px;
      }
      .delta {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 10px 12px;
        border: 1px solid var(--fd-line);
        border-radius: 10px;
      }
      .delta span {
        font-size: 0.72rem;
        color: var(--fd-ink-soft);
      }
      .delta strong {
        font-family: var(--fd-font-display);
        font-size: 1.15rem;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .delta strong.alert {
        color: var(--fd-brick);
      }
      .top-cat {
        display: flex;
        align-items: baseline;
        gap: 6px;
        margin: 0 0 6px;
        font-size: 0.82rem;
        color: var(--fd-ink-soft);
      }
      .top-cat strong {
        color: var(--fd-ink);
      }
      .top-cat span {
        margin-left: auto;
        font-variant-numeric: tabular-nums;
        color: var(--fd-ink);
        font-weight: 600;
      }
      .label {
        margin: 16px 0 4px;
        font-size: 0.76rem;
        font-weight: 600;
        color: var(--fd-ink-soft);
      }
      .unusual {
        list-style: none;
        padding: 0;
        margin: 0;
      }
      .unusual li {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        padding: 6px 0;
        font-size: 0.85rem;
      }
      .unusual .meta {
        color: var(--fd-ink-soft);
      }
      .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex: none;
      }
      .cat-rows {
        list-style: none;
        margin: 12px 0 0;
        padding: 0;
      }
      .cat-rows li {
        border-bottom: 1px solid var(--fd-line);
      }
      .cat-rows li:last-child {
        border-bottom: 0;
      }
      .cat-rows a {
        display: grid;
        grid-template-columns: 8px minmax(0, 1fr) auto;
        align-items: center;
        gap: 10px;
        padding: 11px 4px;
        color: inherit;
        font-size: 0.87rem;
        text-decoration: none;
      }
      .cat-rows a:hover strong,
      .cat-rows a:focus-visible strong {
        text-decoration: underline;
        text-underline-offset: 2px;
      }
      .cat-rows strong {
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .cat-total {
        font-variant-numeric: tabular-nums;
        font-size: 0.86rem;
        font-weight: 600;
      }
      .muted {
        color: var(--fd-ink-soft);
      }

      /* Recent */
      .recent-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
      }
      .view-all {
        margin-right: 22px;
        font-size: 0.8rem;
        font-weight: 600;
        color: var(--fd-ink);
        text-decoration: none;
        border-bottom: 1px solid var(--fd-line-strong);
      }
      .recent {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .recent li {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 0;
        border-bottom: 1px solid var(--fd-line);
      }
      .recent li:last-child {
        border-bottom: 0;
      }
      .tx-dot {
        width: 8px;
        height: 8px;
        border-radius: 2px;
        flex: none;
      }
      .tx-main {
        min-width: 0;
        flex: 1;
      }
      .tx-main strong {
        font-size: 0.9rem;
        font-weight: 600;
      }
      .meta {
        display: block;
        font-size: 0.75rem;
        color: var(--fd-ink-soft);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .amount {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .amount.income {
        color: var(--fd-good);
      }
      .amount.expense {
        color: var(--fd-brick);
      }

      @media (max-width: 1100px) {
        .cols,
        .grid {
          grid-template-columns: minmax(0, 1fr);
        }
        .wide {
          grid-column: auto;
        }
      }
      @media (max-width: 780px) {
        :host {
          gap: 18px;
        }
        .answer {
          grid-template-columns: 1fr;
          border-radius: 16px;
        }
        .answer-left {
          padding: 24px 20px 20px;
        }
        .answer-right {
          border-left: 0;
          border-top: 1px solid
            color-mix(in srgb, var(--fd-on-pine) 18%, transparent);
          padding: 14px 18px 18px;
        }
        .answer-value {
          font-size: clamp(2.2rem, 11vw, 2.9rem);
        }
        .answer-accounts {
          line-height: 1.8;
        }
        .account-line {
          white-space: normal;
        }
        .chart {
          height: 210px;
        }
        .account-bar {
          width: 100%;
          margin-right: 0;
        }
        mat-card .mat-mdc-card-header {
          padding: 16px 16px 0;
        }
        mat-card .mat-mdc-card-content {
          padding: 12px 16px 16px;
        }
        .delta strong {
          font-size: 1rem;
        }
        .deltas {
          gap: 8px;
          margin-bottom: 12px;
        }
        .delta {
          padding: 8px 10px;
        }
        .top-cat {
          flex-wrap: wrap;
        }
        .top-cat span {
          margin-left: 0;
          flex-basis: 100%;
        }
        .unusual .meta {
          flex-basis: 100%;
          padding-left: 14px;
        }
        .recent-head {
          align-items: baseline;
        }
        .view-all {
          margin-right: 16px;
        }
        .recent li {
          gap: 10px;
          padding: 12px 0;
        }
        .recent .amount {
          font-size: 0.9rem;
          text-align: right;
          max-width: 46%;
          overflow-wrap: anywhere;
        }
      }
      /* The forecast subtitle gains a second line once the projection lands
         on the narrowest phones; keep both lines' room from the start. */
      @media (max-width: 399px) {
        mat-card.wide mat-card-subtitle {
          min-height: 48px;
        }
      }
      /* The loading/error panel lives inside a list row; it must span the row. */
      .recent li.state-row {
        display: block;
        padding: 0;
        border-bottom: 0;
      }
      .recent li.state-row ::ng-deep .state {
        width: 100%;
      }
    `,
  ],
})
export class Dashboard implements OnDestroy {
  private readonly reports = inject(ReportsApi);
  private readonly accountsApi = inject(AccountsApi);
  private readonly txApi = inject(TransactionsApi);
  private readonly budgetsApi = inject(BudgetsApi);
  private readonly goalsApi = inject(GoalsApi);
  private readonly subscriptionsApi = inject(SubscriptionsApi);
  private readonly theme = inject(ThemeService);
  private readonly actions = inject(PageActions);
  private readonly router = inject(Router);
  readonly onboarding = inject(Onboarding);

  readonly summary = signal<Summary | null>(null);
  readonly accounts = signal<Account[]>([]);
  readonly categoryTotals = signal<CategoryTotal[]>([]);
  readonly cashflow = signal<CashflowPoint[]>([]);
  readonly hasFlow = (point: CashflowPoint) => Number(point.incomeMinor) > 0 || Number(point.expenseMinor) > 0;
  readonly insights = signal<Insights | null>(null);
  readonly forecast = signal<Forecast | null>(null);
  readonly recent = signal<Transaction[]>([]);
  readonly budgets = signal<Budget[]>([]);
  readonly goals = signal<Goal[]>([]);
  readonly subscriptions = signal<Subscription[]>([]);
  /**
   * One flag per request, not one for the whole page. A single dead endpoint
   * used to leave every other card showing empty-state copy with no retry,
   * because the page only went into its error state when all seven failed.
   */
  readonly failed = {
    summary: false,
    accounts: false,
    categories: false,
    cashflow: false,
    insights: false,
    forecast: false,
    recent: false,
    budgets: false,
    goals: false,
    subscriptions: false,
  };
  /**
   * One "still waiting" flag per request, the mirror of `failed`. Cards and the
   * hero use these so each area stops skeletoning as soon as its own answer
   * lands instead of waiting for the slowest of the nine calls.
   */
  readonly loading = signal({
    summary: true,
    accounts: true,
    categories: true,
    cashflow: true,
    insights: true,
    forecast: true,
    recent: true,
    budgets: true,
    goals: true,
    subscriptions: true,
  });

  /** Nothing has answered yet: show skeletons, never Rp 0. */
  readonly booting = signal(true);
  /** Every request failed and there is nothing to show. */
  readonly broke = signal(false);

  /** The headline keeps its slot even when its sentence is not ready yet. */
  readonly ledeHidden = computed(() => this.booting() || this.broke() || this.failed.insights);
  /** Three skeleton bars for the account list while accounts is pending. */
  readonly placeholderRows = [0, 1, 2];

  /** The "Needs a look" card is only as complete as its three sources. */
  readonly attentionPending = computed(
    () => this.loading().budgets || this.loading().subscriptions || this.loading().accounts,
  );

  readonly monthName = new Date().toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });

  readonly noAccounts = computed(() =>
    !this.loading().accounts && !this.failed.accounts && !this.accounts().length,
  );
  monthRange = { from: '', to: '' };

  readonly totalBalance = computed(() =>
    this.accounts().reduce((sum, a) => sum + Number(a.balanceMinor), 0),
  );

  /** Every account in the red, for the needs-a-look list. */
  readonly overdrawn = computed(() => this.accounts().filter((a) => Number(a.balanceMinor) < 0));

  /** Budgets that are over or close to their limit, most used first. */
  readonly watchedBudgets = computed(() =>
    [...this.budgets()]
      .filter((b) => b.percentUsed >= 60)
      .sort((a, b) => b.percentUsed - a.percentUsed)
      .slice(0, 3),
  );

  /** Subscriptions charged in the next 7 days, soonest first. */
  readonly upcomingBills = computed(() =>
    [...this.subscriptions()]
      .filter((s) => s.isActive && s.daysUntil >= 0 && s.daysUntil <= 7)
      .sort((a, b) => a.daysUntil - b.daysUntil),
  );

  /** The same bills, for the agenda card. */
  readonly agenda = this.upcomingBills;
  readonly billDay = signal('');
  readonly billDates = computed(() => [...new Set(this.agenda().map(s => s.nextPaymentOn))]);
  readonly visibleBills = computed(() =>
    this.agenda().filter(s => !this.billDay() || s.nextPaymentOn === this.billDay()),
  );

  /** First three accounts for the stacked preview; the rest live on /accounts. */
  readonly previewAccounts = computed(() => this.accounts().slice(0, 3));

  readonly hiddenAccountCount = computed(() => Math.max(0, this.accounts().length - 3));

  /** Categories with spending this month, largest first, for the ring and rows. */
  readonly spendCategories = computed(() =>
    [...this.categoryTotals()].filter(c => Number(c.totalMinor) > 0).sort((a, b) => Number(b.totalMinor) - Number(a.totalMinor)),
  );

  brandOf(account: Account): AccountBrand | null {
    return account.logoKey
      ? ACCOUNT_BRANDS.find((b) => b.key === account.logoKey) ?? accountBrand(account.name)
      : accountBrand(account.name);
  }

  accountInitials(name: string): string {
    return accountInitials(name);
  }

  /** The month-over-month sentence under the page title. */
  readonly headline = computed(() => {
    const pct = this.insights()?.monthOverMonth?.expenseChangePct;
    if (pct === null || pct === undefined) {
      return 'Your money at a glance.';
    }
    const spent = Number(this.summary()?.expenseMinor ?? 0);
    const dir = pct > 0 ? 'more' : 'less';
    const needs = this.needsLook();
    return `You spent ${Math.abs(pct)}% ${dir} than last month, Rp ${this.fmt(
      spent,
    )} so far.${needs ? ` ${needs} ${needs === 1 ? 'thing needs' : 'things need'} a look.` : ''}`;
  });

  readonly needsLook = computed(
    () => this.watchedBudgets().length + this.upcomingBills().length + this.overdrawn().length,
  );

  /**
   * The count under "Needs a look". While the card is still checking it must
   * not claim there is nothing to do, and if a source failed it can only
   * give a lower bound.
   */
  readonly attentionSubtitle = computed(() => {
    if (this.attentionPending()) {
      return 'Checking what needs you';
    }
    const n = this.needsLook();
    const partial =
      this.failed.budgets || this.failed.subscriptions || this.failed.accounts;
    if (partial) {
      return n === 0 ? 'Could not check everything' : `At least ${n} thing${n === 1 ? '' : 's'}`;
    }
    return n === 0 ? 'Nothing needs you right now' : `${n} thing${n === 1 ? '' : 's'}`;
  });

  readonly monthStats = computed(() => {
    const s = this.summary();
    return [
      { label: 'Income', value: s?.incomeMinor ?? 0, negative: false },
      { label: 'Expenses', value: s?.expenseMinor ?? 0, negative: false },
      {
        label: 'Net',
        value: s?.netMinor ?? 0,
        negative: Number(s?.netMinor ?? 0) < 0,
      },
    ];
  });

  /** Signed amount, the one format every list uses. */
  signed(minor: number, type: 'in' | 'out' | 'move'): string {
    const sign = type === 'in' ? '+' : type === 'out' ? '-' : '';
    return `${sign}${this.fmt(Math.abs(minor))}`;
  }

  /** Full-rupiah grouping, used where the pipe would add a currency symbol. */
  fmt(minor: number): string {
    // IDR has no fractional unit, so the smallest unit is the rupiah itself.
    return new Intl.NumberFormat('id-ID').format(Math.round(minor));
  }

  /** Numeric view of a string|number API amount, for comparisons in templates. */
  num(value: string | number | null | undefined): number {
    return Number(value ?? 0);
  }

  /** Days left in the current month, for the budget sentences. */
  daysLeftInMonth(): number {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
  }

  private readonly palette = computed<ChartPalette>(() =>
    this.theme.theme() === 'dark' ? DARK_CHART : LIGHT_CHART,
  );

  readonly pieOption = computed<EChartsCoreOption>(() => {
    const p = this.palette();
    return {
      textStyle: { fontFamily: p.font, color: p.ink },
      tooltip: {
        trigger: 'item',
        backgroundColor: p.pine,
        borderWidth: 0,
        textStyle: { color: '#f4f0e3', fontFamily: p.font },
      },
      legend: {
        bottom: 0,
        icon: 'circle',
        itemWidth: 8,
        itemHeight: 8,
        textStyle: { color: p.soft, fontFamily: p.font, fontSize: 11 },
      },
      series: [
        {
          type: 'pie',
          radius: ['50%', '72%'],
          center: ['50%', '42%'],
          itemStyle: { borderRadius: 4, borderColor: p.paper, borderWidth: 2 },
          label: { show: false },
          data: this.categoryTotals().map((c) => ({
            name: c.categoryName,
            value: Number(c.totalMinor),
            itemStyle: c.color ? { color: c.color } : undefined,
          })),
        },
      ],
    };
  });

  readonly barOption = computed<EChartsCoreOption>(() => {
    const p = this.palette();
    const points = this.cashflow();
    return {
      textStyle: { fontFamily: p.font, color: p.ink },
      tooltip: {
        trigger: 'axis',
        backgroundColor: p.pine,
        borderWidth: 0,
        textStyle: { color: '#f4f0e3', fontFamily: p.font },
      },
      legend: {
        bottom: 0,
        icon: 'circle',
        itemWidth: 8,
        itemHeight: 8,
        textStyle: { color: p.soft, fontFamily: p.font, fontSize: 11 },
      },
      grid: {
        left: 4,
        right: 8,
        top: 12,
        bottom: 32,
        outerBoundsMode: 'same',
        outerBoundsContain: 'axisLabel',
      },
      xAxis: {
        type: 'category',
        data: points.map((point) => point.month),
        axisLine: { lineStyle: { color: p.line } },
        axisTick: { show: false },
        axisLabel: { color: p.soft, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: p.line, type: 'dashed' } },
        axisLabel: {
          color: p.soft,
          fontSize: 11,
          formatter: (v: number) => this.short(v),
        },
      },
      series: [
        {
          name: 'Income',
          type: 'bar',
          barWidth: 10,
          itemStyle: { color: p.pine, borderRadius: [3, 3, 0, 0] },
          data: points.map((point) => Number(point.incomeMinor)),
        },
        {
          name: 'Expense',
          type: 'bar',
          barWidth: 10,
          itemStyle: { color: p.brick, borderRadius: [3, 3, 0, 0] },
          data: points.map((point) => Number(point.expenseMinor)),
        },
      ],
    };
  });

  readonly forecastOption = computed<EChartsCoreOption>(() => {
    const p = this.palette();
    const f = this.forecast();
    const months = f?.months ?? [];
    const start = f ? [Number(f.currentBalanceMinor)] : [];
    return {
      textStyle: { fontFamily: p.font, color: p.ink },
      tooltip: {
        trigger: 'axis',
        backgroundColor: p.pine,
        borderWidth: 0,
        textStyle: { color: '#f4f0e3', fontFamily: p.font },
      },
      grid: {
        left: 4,
        right: 8,
        top: 16,
        bottom: 24,
        outerBoundsMode: 'same',
        outerBoundsContain: 'axisLabel',
      },
      xAxis: {
        type: 'category',
        data: ['Now', ...months.map((m) => m.month)],
        axisLine: { lineStyle: { color: p.line } },
        axisTick: { show: false },
        axisLabel: { color: p.soft, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: p.line, type: 'dashed' } },
        axisLabel: {
          color: p.soft,
          fontSize: 11,
          formatter: (v: number) => this.short(v),
        },
      },
      series: [
        {
          name: 'Projected balance',
          type: 'line',
          smooth: 0.3,
          symbol: 'circle',
          symbolSize: 5,
          lineStyle: { color: p.marigold, width: 2 },
          itemStyle: { color: p.marigold },
          areaStyle: { color: p.marigold, opacity: 0.08 },
          data: [...start, ...months.map((m) => Number(m.projectedBalanceMinor))],
        },
      ],
    };
  });

  constructor() {
    this.load();
  }

  /** The head action adds a transaction, or opens account setup while none exists. */
  private setAddAction(canAddTransaction: boolean): void {
    this.actions.set({
      label: canAddTransaction ? 'Add transaction' : 'Add an account',
      icon: 'add',
      run: () => {
        void this.router.navigate([canAddTransaction ? '/transactions' : '/accounts'], {
          queryParams: { add: 1 },
        });
      },
    });
  }

  ngOnDestroy(): void {
    this.actions.clear();
  }

  /**
   * Loads the dashboard. Each request is independent, so one failing endpoint
   * must not blank the whole page. A failed card keeps the last good value
   * on screen marked stale and offers a retry; the page-wide error state is
   * only for the case where nothing arrived at all.
   */
  load(): void {
    const today = new Date();
    // Local calendar dates, not UTC: toISOString() on a local midnight shifts
    // back a day east of UTC, so a 31st could fall outside its own month.
    const pad = (n: number) => String(n).padStart(2, '0');
    const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const from = localDate(new Date(today.getFullYear(), today.getMonth(), 1));
    const to = localDate(new Date(today.getFullYear(), today.getMonth() + 1, 0));
    const range = { from, to };
    this.monthRange = range;

    this.actions.clear();
    this.booting.set(true);
    this.broke.set(false);
    this.loading.set({
      summary: true,
      accounts: true,
      categories: true,
      cashflow: true,
      insights: true,
      forecast: true,
      recent: true,
      budgets: true,
      goals: true,
      subscriptions: true,
    });
    for (const key of Object.keys(this.failed) as (keyof Dashboard['failed'])[]) {
      this.failed[key] = false;
    }

    let pending = 10;
    const done = (ok: boolean, key: keyof Dashboard['failed']) => {
      this.failed[key] = !ok;
      this.loading.update((s) => ({ ...s, [key]: false }));
      pending -= 1;
      if (pending === 0) {
        this.booting.set(false);
        this.broke.set(Object.values(this.failed).every(Boolean));
      }
    };

    this.reports.summary(range).subscribe({
      next: (s) => {
        this.summary.set(s);
        done(true, 'summary');
      },
      error: () => done(false, 'summary'),
    });
    this.reports.byCategory(range).subscribe({
      next: (c) => {
        this.categoryTotals.set(c);
        done(true, 'categories');
      },
      error: () => done(false, 'categories'),
    });
    this.reports.cashflow(6).subscribe({
      next: (c) => {
        this.cashflow.set(c);
        done(true, 'cashflow');
      },
      error: () => done(false, 'cashflow'),
    });
    this.reports.insights().subscribe({
      next: (i) => {
        this.insights.set(i);
        done(true, 'insights');
      },
      error: () => done(false, 'insights'),
    });
    this.reports.forecast(6).subscribe({
      next: (f) => {
        this.forecast.set(f);
        done(true, 'forecast');
      },
      error: () => done(false, 'forecast'),
    });
    this.accountsApi.list().subscribe({
      next: (a) => {
        this.accounts.set(a);
        // A new user has no account yet. Adding a transaction cannot work
        // until one exists, so the head action opens account setup instead.
        this.setAddAction(a.length > 0);
        done(true, 'accounts');
      },
      error: () => done(false, 'accounts'),
    });
    this.txApi.list({ limit: 5 }).subscribe({
      next: (res) => {
        this.recent.set(res.items ?? []);
        done(true, 'recent');
      },
      error: () => done(false, 'recent'),
    });
    this.budgetsApi.list().subscribe({
      next: (b) => {
        this.budgets.set(b);
        done(true, 'budgets');
      },
      error: () => done(false, 'budgets'),
    });
    this.goalsApi.list().subscribe({
      next: (g) => {
        this.goals.set(g);
        done(true, 'goals');
      },
      error: () => done(false, 'goals'),
    });
    // The setup step also needs subscriptions outside this week's window.
    this.subscriptionsApi.list().subscribe({
      next: (s) => {
        this.subscriptions.set(s);
        if (!this.billDates().includes(this.billDay())) this.billDay.set('');
        done(true, 'subscriptions');
      },
      error: () => done(false, 'subscriptions'),
    });
  }

  delta(value: number | null | undefined): string {
    if (value === null || value === undefined) {
      return 'no previous month';
    }
    return `${value > 0 ? '+' : ''}${value}%`;
  }

  private short(value: number): string {
    if (Math.abs(value) >= 1_000_000) {
      return `${(value / 1_000_000).toFixed(1)}jt`;
    }
    if (Math.abs(value) >= 1_000) {
      return `${(value / 1_000).toFixed(0)}rb`;
    }
    return String(value);
  }
}

import { Routes } from '@angular/router';
import { authGuard, guestGuard, landingCanMatch } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register/register').then((m) => m.Register),
  },
  {
    path: 'welcome',
    loadComponent: () => import('./features/auth/welcome/welcome').then((m) => m.Welcome),
  },
  {
    // Guests and visitors without a reachable API can use the public page.
    path: '',
    pathMatch: 'full',
    canMatch: [landingCanMatch],
    loadComponent: () => import('./features/landing/landing').then((m) => m.Landing),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell/shell').then((m) => m.Shell),
    children: [
      {
        path: '',
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'transactions',
        loadComponent: () =>
          import('./features/transactions/transactions').then((m) => m.Transactions),
      },
      {
        path: 'accounts',
        loadComponent: () => import('./features/accounts/accounts').then((m) => m.Accounts),
      },
      {
        path: 'budgets',
        loadComponent: () => import('./features/budgets/budgets').then((m) => m.Budgets),
      },
      {
        path: 'recurring',
        loadComponent: () => import('./features/recurring/recurring').then((m) => m.Recurring),
      },
      {
        path: 'investments',
        loadComponent: () =>
          import('./features/investments/investments').then((m) => m.Investments),
      },
      {
        path: 'goals',
        loadComponent: () => import('./features/goals/goals').then((m) => m.Goals),
      },
      {
        path: 'subscriptions',
        loadComponent: () =>
          import('./features/subscriptions/subscriptions').then((m) => m.Subscriptions),
      },
      {
        path: 'currencies',
        loadComponent: () => import('./features/currencies/currencies').then((m) => m.Currencies),
      },
      {
        path: 'settings',
        loadComponent: () => import('./features/settings/settings').then((m) => m.Settings),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];

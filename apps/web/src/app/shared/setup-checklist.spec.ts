import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SetupChecklist } from './setup-checklist';
import { Onboarding } from '../core/onboarding';

function setup(inputs: {
  accounts?: unknown[];
  transactions?: unknown[];
  budgets?: unknown[];
  goals?: unknown[];
  planUnknown?: boolean;
  accountUnknown?: boolean;
  subscriptions?: unknown[];
}) {
  const fixture = TestBed.createComponent(SetupChecklist);
  fixture.componentRef.setInput('accounts', inputs.accounts ?? []);
  fixture.componentRef.setInput('transactions', inputs.transactions ?? []);
  fixture.componentRef.setInput('budgets', inputs.budgets ?? []);
  fixture.componentRef.setInput('goals', inputs.goals ?? []);
  fixture.componentRef.setInput('planUnknown', inputs.planUnknown ?? false);
  fixture.componentRef.setInput('accountUnknown', inputs.accountUnknown ?? false);
  fixture.componentRef.setInput('subscriptions', inputs.subscriptions ?? []);
  fixture.detectChanges();
  return {
    fixture,
    el: fixture.nativeElement as HTMLElement,
    component: fixture.componentInstance,
  };
}

describe('SetupChecklist', () => {
  beforeEach(() => {
    localStorage.removeItem('fd.onboarding');
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('shows all three steps unchecked for a brand-new user', () => {
    const { el } = setup({});
    expect(el.querySelector('[aria-label="Set up your ledger"]')).toBeTruthy();
    expect(el.textContent).toContain('0 of 3');
    expect(el.querySelectorAll('li').length).toBe(3);
    expect(el.querySelectorAll('li.done').length).toBe(0);
  });

  it('ticks a step only when the data says it is done', () => {
    const { el } = setup({ accounts: [{ id: '1' }] });
    expect(el.querySelectorAll('.filled').length).toBe(1);
    expect(el.textContent).toContain('1 of 3');
  });

  it('never suggests creating another account if accounts failed', () => {
    const { el } = setup({ accountUnknown: true, transactions: [{}] });
    expect(el.textContent).not.toContain('Add an account');
    expect(el.querySelector('a')).toBeNull();
    expect(el.querySelectorAll('li.done').length).toBe(1);
    expect(el.textContent).not.toContain('of 3');
  });

  it('offers just the next action once the account is ready', () => {
    const { el } = setup({ accounts: [{ id: '1' }] });
    expect(el.querySelectorAll('a').length).toBe(1);
    expect(el.querySelector('.go')?.getAttribute('href')).toBe('/transactions?add=1');
    expect(el.querySelector('h2')?.textContent).toContain('Record a transaction');
  });

  it('offers a budget and a goal after a first transaction', () => {
    const { el } = setup({ accounts: [{}], transactions: [{}] });
    expect(el.querySelectorAll('.filled').length).toBe(2);
    expect(el.querySelector('.go')?.getAttribute('href')).toBe('/budgets');
    expect(el.querySelector('.alt')?.getAttribute('href')).toBe('/goals');
  });

  it('collapses to all done when a budget or a goal exists', () => {
    const { el } = setup({
      accounts: [{ id: '1' }],
      transactions: [{ id: '1' }],
      goals: [{ id: '1' }],
    });
    expect(el.querySelectorAll('.filled').length).toBe(3);
    expect(el.textContent).toContain('All set');
  });

  it('counts a budget or a goal as the third step', () => {
    const { el } = setup({
      accounts: [{ id: '1' }],
      transactions: [{ id: '1' }],
      budgets: [{ id: '1' }],
    });
    expect(el.querySelectorAll('.filled').length).toBe(3);
  });

  it('removes itself when every step is done', () => {
    const { fixture, el, component } = setup({
      accounts: [{ id: '1' }],
      transactions: [{ id: '1' }],
      budgets: [{ id: '1' }],
    });
    fixture.detectChanges();
    expect(component.doneCount()).toBe(3);
    const stored = localStorage.getItem('fd.onboarding');
    expect(stored && JSON.parse(stored).dismissed).toBe(true);
    expect(el.querySelector('fd-setup-checklist')).toBeNull();
  });

  it('puts the unfinished step matching the goal first', () => {
    localStorage.setItem(
      'fd.onboarding',
      JSON.stringify({ dismissed: false, goal: 'save', hintsSeen: [] }),
    );
    const { el } = setup({ accounts: [{ id: '1' }] });
    const first = el.querySelector('h2');
    expect(first?.textContent).toContain('Choose a savings goal');
  });

  it('puts the account first for every goal while no account exists', () => {
    for (const goal of ['spend', 'save', 'bills'] as const) {
      TestBed.inject(Onboarding).setGoal(goal);
      const { el } = setup({});
      const first = el.querySelector('li .t');
      expect(first?.textContent).toContain('Add an account');
    }
  });

  it('points the bills goal at subscriptions once an account exists', () => {
    localStorage.setItem(
      'fd.onboarding',
      JSON.stringify({ dismissed: false, goal: 'bills', hintsSeen: [] }),
    );
    const { el } = setup({ accounts: [{ id: '1' }] });
    const first = el.querySelector('h2');
    expect(first?.textContent).toContain('Add a subscription');
    const link = el.querySelector('.go');
    expect(link?.getAttribute('href')).toContain('/subscriptions');
  });

  it('keeps confirmed steps ticked while the plan is still pending', () => {
    const { el } = setup({ accounts: [{}], planUnknown: true });
    expect(el.querySelectorAll('li.done').length).toBe(1);
    expect(el.textContent).toContain('Checking progress');
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/transactions?add=1');
  });

  it('checks a subscription independently of a budget and a transaction', () => {
    TestBed.inject(Onboarding).setGoal('bills');
    const { fixture, component } = setup({ accounts: [{}], budgets: [{}] });
    expect(component.doneCount()).toBe(1);
    fixture.componentRef.setInput('subscriptions', [{}]);
    fixture.detectChanges();
    expect(component.doneCount()).toBe(2);
    expect(component.next()?.key).toBe('transaction');
  });
});

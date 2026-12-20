import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SetupChecklist } from './setup-checklist';
import { Onboarding } from '../core/onboarding';

function setup(inputs: { accounts?: unknown[]; transactions?: unknown[]; budgets?: unknown[]; goals?: unknown[]; pending?: boolean }) {
  const fixture = TestBed.createComponent(SetupChecklist);
  fixture.componentRef.setInput('accounts', inputs.accounts ?? []);
  fixture.componentRef.setInput('transactions', inputs.transactions ?? []);
  fixture.componentRef.setInput('budgets', inputs.budgets ?? []);
  fixture.componentRef.setInput('goals', inputs.goals ?? []);
  fixture.componentRef.setInput('pending', inputs.pending ?? false);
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
    expect(el.textContent).toContain('Set up your ledger');
    expect(el.textContent).toContain('0 of 3');
    expect(el.querySelectorAll('li').length).toBe(3);
    expect(el.querySelectorAll('li.done').length).toBe(0);
  });

  it('ticks a step only when the data says it is done', () => {
    const { el } = setup({ accounts: [{ id: '1' }] });
    expect(el.querySelectorAll('li.done').length).toBe(1);
    expect(el.textContent).toContain('1 of 3');
  });

  it('never ticks while the data is still loading', () => {
    const { el } = setup({ accounts: [{ id: '1' }], pending: true });
    expect(el.querySelectorAll('li.done').length).toBe(0);
  });

  it('hides the action links on finished rows and keeps them on open ones', () => {
    const { el } = setup({ accounts: [{ id: '1' }] });
    const done = el.querySelector('li.done');
    expect(done?.querySelector('a')).toBeNull();
    const open = el.querySelector('li:not(.done)');
    expect(open?.querySelector('a')).not.toBeNull();
  });

  it('collapses to all done when a budget or a goal exists', () => {
    const { el } = setup({ accounts: [{ id: '1' }], transactions: [{ id: '1' }], goals: [{ id: '1' }] });
    expect(el.querySelectorAll('li.done').length).toBe(3);
    expect(el.textContent).toContain('All set');
  });

  it('counts a budget or a goal as the third step', () => {
    const { el } = setup({ accounts: [{ id: '1' }], transactions: [{ id: '1' }], budgets: [{ id: '1' }] });
    expect(el.querySelectorAll('li.done').length).toBe(3);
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
    localStorage.setItem('fd.onboarding', JSON.stringify({ dismissed: false, goal: 'save', hintsSeen: [] }));
    const { el } = setup({ accounts: [{ id: '1' }] });
    const first = el.querySelector('li:not(.done) .t');
    expect(first?.textContent).toContain('Set one budget or goal');
  });
});

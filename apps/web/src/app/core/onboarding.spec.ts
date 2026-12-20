import { TestBed } from '@angular/core/testing';
import { Onboarding } from './onboarding';

describe('Onboarding', () => {
  beforeEach(() => {
    localStorage.removeItem('fd.onboarding');
    TestBed.configureTestingModule({});
  });

  it('starts undismissed with no goal and no hints seen', () => {
    const service = TestBed.inject(Onboarding);
    expect(service.state().dismissed).toBe(false);
    expect(service.state().goal).toBeNull();
    expect(service.state().hintsSeen).toEqual([]);
  });

  it('dismisses and remembers the dismissal across instances', () => {
    TestBed.inject(Onboarding).dismiss();
    expect(localStorage.getItem('fd.onboarding')).toContain('"dismissed":true');
    expect(TestBed.inject(Onboarding).state().dismissed).toBe(true);
  });

  it('records a hint once and does not duplicate it', () => {
    const service = TestBed.inject(Onboarding);
    service.markHint('accounts');
    service.markHint('accounts');
    expect(service.hasHint('accounts')).toBe(true);
    expect(service.hasHint('budgets')).toBe(false);
    expect(service.state().hintsSeen).toEqual(['accounts']);
  });

  it('ignores a stored goal that is not one of the three', () => {
    localStorage.setItem('fd.onboarding', JSON.stringify({ dismissed: false, goal: 'all', hintsSeen: [] }));
    expect(TestBed.inject(Onboarding).state().goal).toBeNull();
  });
});

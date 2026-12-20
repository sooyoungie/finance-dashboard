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

  it('reset clears the previous account state for a new sign-up', () => {
    const service = TestBed.inject(Onboarding);
    service.completeWelcome('save');
    service.markHint('overview');
    service.reset();
    expect(service.state().dismissed).toBe(false);
    expect(service.state().goal).toBeNull();
    expect(service.state().hintsSeen).toEqual([]);
    expect(JSON.parse(localStorage.getItem('fd.onboarding') ?? '{}')).toEqual({
      dismissed: false,
      welcomeSeen: false,
      goal: null,
      hintsSeen: [],
    });
  });

  it('completeWelcome stores the goal and marks the welcome seen', () => {
    TestBed.inject(Onboarding).completeWelcome('save');
    const stored = JSON.parse(localStorage.getItem('fd.onboarding') ?? '{}');
    expect(stored.welcomeSeen).toBe(true);
    expect(stored.goal).toBe('save');
    expect(TestBed.inject(Onboarding).state().welcomeSeen).toBe(true);
  });

  it('completing the welcome does not dismiss the checklist', () => {
    // The old bug: welcome completion and the checklist shared one dismissal
    // bit, so a new account that chose a goal never saw the checklist card.
    const service = TestBed.inject(Onboarding);
    service.completeWelcome('save');
    expect(service.state().dismissed).toBe(false);
  });

  it('a stored state from before welcomeSeen existed reads as welcome seen', () => {
    localStorage.setItem('fd.onboarding', JSON.stringify({ dismissed: true, goal: 'bills', hintsSeen: [] }));
    expect(TestBed.inject(Onboarding).state().welcomeSeen).toBe(true);
  });

  it('ignores a stored goal that is not one of the three', () => {
    localStorage.setItem('fd.onboarding', JSON.stringify({ dismissed: false, goal: 'all', hintsSeen: [] }));
    expect(TestBed.inject(Onboarding).state().goal).toBeNull();
  });
});

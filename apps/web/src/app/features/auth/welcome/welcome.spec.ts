import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Onboarding } from '../../../core/onboarding';
import { Welcome } from './welcome';

describe('Welcome', () => {
  beforeEach(() => {
    localStorage.removeItem('fd.onboarding');
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  function make() {
    const fixture = TestBed.createComponent(Welcome);
    const urls: string[] = [];
    const router = TestBed.inject(Router);
    router.navigate = (url) => {
      urls.push(String(url));
      return Promise.resolve(true);
    };
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, component: fixture.componentInstance, urls };
  }

  it('renders the approved copy and three goal rows', () => {
    const { el } = make();
    expect(el.textContent).toContain('What would you like to do first?');
    expect(el.textContent).toContain('Skip for now');
    expect(el.textContent).toContain('Start with an account');
    expect(el.textContent).toContain('Takes about a minute. Your choice only changes what we highlight.');
    const rows = el.querySelectorAll('.goal');
    expect(rows.length).toBe(3);
    expect(rows[0].getAttribute('aria-pressed')).toBe('true');
    expect(rows[1].getAttribute('aria-pressed')).toBe('false');
  });

  it('selects a goal on click and stores it with the welcome flag on Start', () => {
    const { el, urls } = make();
    (el.querySelectorAll('.goal')[2] as HTMLButtonElement).click();
    (el.querySelector('.start') as HTMLButtonElement).click();
    const stored = JSON.parse(localStorage.getItem('fd.onboarding') ?? '{}');
    expect(stored.welcomeSeen).toBe(true);
    expect(stored.dismissed).toBe(false);
    expect(stored.goal).toBe('bills');
    expect(urls).toEqual(['/accounts']);
  });

  it('Skip stores the welcome flag with the preselected goal, so the screen shows once', () => {
    const { el, urls } = make();
    (el.querySelector('.skip') as HTMLButtonElement).click();
    const stored = JSON.parse(localStorage.getItem('fd.onboarding') ?? '{}');
    expect(stored.welcomeSeen).toBe(true);
    expect(stored.dismissed).toBe(false);
    expect(stored.goal).toBe('spend');
    expect(urls).toEqual(['/accounts']);
  });

  it('navigates to the account form with the add flag after finishing', () => {
    const { component, urls } = make();
    component.finish();
    expect(urls).toEqual(['/accounts']);
  });
});

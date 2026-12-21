import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Settings } from './settings';

describe('Settings', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.removeItem('fd.accessToken');
    localStorage.removeItem('fd-theme');
    localStorage.removeItem('fd.onboarding');
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [Settings],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).user.set({
      id: 'user-1',
      email: 'demo@example.com',
      displayName: 'Demo User',
      baseCurrency: 'IDR',
      timezone: 'Asia/Jakarta',
    });
  });

  function make() {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();
    return {
      fixture,
      el: fixture.nativeElement as HTMLElement,
      component: fixture.componentInstance,
    };
  }

  it('shows the email read-only and the password masked with a toggle', () => {
    const { el, fixture } = make();
    expect(el.textContent).toContain('demo@example.com');
    const passwordCard = el.querySelectorAll('.fact')[1];
    expect(passwordCard?.textContent).toContain('••••••••••');
    const toggle = passwordCard?.querySelector<HTMLButtonElement>('button');
    toggle?.click();
    fixture.detectChanges();
    expect(passwordCard?.textContent).toContain('Not stored on this device');
  });

  it('edits the display name and saves it to the account', async () => {
    const { el, fixture, component } = make();
    // Angular's zoneless tests do not replay `input` events into the signal
    // reliably; the component's own signal is the source of truth here.
    component.name.set('Renamed');
    fixture.detectChanges();
    // The Save button only exists while the field differs from the saved name.
    const save = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.includes('Save name'),
    );
    save!.click();
    await fixture.whenStable();
    const put = http.expectOne(
      (r) => r.method === 'PUT' && r.url.includes('/users/me'),
    );
    expect(put.request.body).toEqual({ displayName: 'Renamed' });
    put.flush({ displayName: 'Renamed', email: 'demo@example.com', theme: 'light' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(TestBed.inject(AuthService).user()?.displayName).toBe('Renamed');
  });

  it('picks a theme and applies it at once', async () => {
    const { el, fixture } = make();
    const dark = Array.from(el.querySelectorAll<HTMLButtonElement>('.theme-card')).find(
      (b) => b.textContent?.trim().startsWith('Dark'),
    );
    dark!.click();
    await fixture.whenStable();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    const put = http.expectOne(
      (r) => r.method === 'PUT' && r.url.includes('/users/me'),
    );
    expect(put.request.body).toEqual({ theme: 'dark' });
    put.flush({ displayName: 'Demo User', email: 'demo@example.com', theme: 'dark' });
  });
});

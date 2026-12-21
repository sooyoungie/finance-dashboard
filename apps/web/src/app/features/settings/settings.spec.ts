import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { authInterceptor } from '../../core/auth/auth.interceptor';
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
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).user.set({
      id: 'user-1',
      email: 'demo@example.com',
      displayName: 'Demo User',
      baseCurrency: 'IDR',
      timezone: 'Asia/Jakarta',
      avatarUrl: null,
    });
    TestBed.inject(AuthService).accessToken.set('test-token');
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
    put.flush({
      displayName: 'Renamed',
      email: 'demo@example.com',
      theme: 'light',
      avatarUrl: null,
    });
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
    put.flush({
      displayName: 'Demo User',
      email: 'demo@example.com',
      theme: 'dark',
      avatarUrl: null,
    });
  });

  it('uploads a picked photo and shows it via a blob object URL', async () => {
    const { component } = make();
    const file = new File(['fake-image-bytes'], 'me.png', { type: 'image/png' });
    const pending = component.onFilePicked({ target: { files: [file], value: '' } } as unknown as Event);
    const put = http.expectOne(
      (r) => r.method === 'PUT' && r.url.includes('/users/me/avatar'),
    );
    expect(put.request.body).toBeInstanceOf(FormData);
    put.flush({
      displayName: 'Demo User',
      email: 'demo@example.com',
      theme: 'light',
      avatarUrl: '/api/v1/users/me/avatar?v=2026-12-21T10%3A00%3A00.000Z',
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    // The page then fetches the bytes itself, since an <img> cannot send
    // the Bearer header the download route requires.
    const get = http.expectOne(
      (r) => r.method === 'GET' && r.url.includes('/users/me/avatar'),
    );
    expect(get.request.headers.get('Authorization')).toContain('Bearer ');
    get.flush(new Blob(['fake-webp-bytes'], { type: 'image/webp' }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(component.avatarUrl()).toMatch(/^blob:/);
    expect(component.avatarError()).toBeNull();
  });

  it('loads an existing avatar on init through the auth interceptor', async () => {
    TestBed.inject(AuthService).user.update((u) =>
      u ? { ...u, avatarUrl: '/api/v1/users/me/avatar?v=1' } : u,
    );
    const { component } = make();
    const get = http.expectOne(
      (r) => r.method === 'GET' && r.url.includes('/users/me/avatar'),
    );
    expect(get.request.headers.get('Authorization')).toContain('Bearer ');
    get.flush(new Blob(['fake-webp-bytes'], { type: 'image/webp' }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(component.avatarUrl()).toMatch(/^blob:/);
  });

  it('falls back to the initial when no avatar exists', () => {
    const { el } = make();
    expect(el.querySelector('.avatar')?.textContent?.trim()).toBe('DU');
  });

  it('shows a plain error when the photo is rejected', async () => {
    const { component } = make();
    const file = new File(['x'], 'me.txt', { type: 'text/plain' });
    const pending = component.onFilePicked({ target: { files: [file], value: '' } } as unknown as Event);
    const put = http.expectOne(
      (r) => r.method === 'PUT' && r.url.includes('/users/me/avatar'),
    );
    put.flush({ message: 'Only PNG, JPEG, or WebP images are allowed.' }, { status: 400, statusText: 'Bad Request' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    await pending;
    expect(component.avatarError()).toContain('could not be saved');
    expect(component.avatarUrl()).toBeNull();
  });

  it('removes the photo and falls back to the initial', async () => {
    const { component } = make();
    const pending = component.removePhoto();
    const del = http.expectOne(
      (r) => r.method === 'DELETE' && r.url.includes('/users/me/avatar'),
    );
    del.flush({
      displayName: 'Demo User',
      email: 'demo@example.com',
      theme: 'light',
      avatarUrl: null,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    await pending;
    expect(component.avatarUrl()).toBeNull();
  });
});

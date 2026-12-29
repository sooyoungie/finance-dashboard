import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { UsersApi } from '../../core/api/users.api';
import { AuthService } from '../../core/auth/auth.service';
import { THEMES, Theme, ThemeService } from '../../core/theme/theme.service';
import { Feedback } from '../../shared/feedback.service';

/**
 * The one place a person changes how the app looks and who they are on it.
 * Sign-in details are shown as facts, not dead inputs: the email is the
 * sign-in identity, and the password is never stored on this device to show.
 */
@Component({
  selector: 'fd-settings',
  imports: [
    CommonModule,
    FormsModule,
    MatButton,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
  ],
  template: `
    <div class="page">
      <section class="card" aria-labelledby="profile-title">
        <h2 id="profile-title">Profile</h2>
        <p class="section-lead">How you appear in Fincodi.</p>

        <div class="avatar-row">
          @if (avatarUrl(); as url) {
            <img class="avatar" [src]="url" alt="Your profile picture" />
          } @else {
            <span class="avatar" aria-hidden="true">{{
              initials() || 'f.'
            }}</span>
          }
          <div class="avatar-copy">
            <strong>Your picture</strong>
            <p>
              A square photo works best. The server resizes it, so any JPG,
              PNG or WebP up to 2 MB is fine.
            </p>
          </div>
        </div>
        <div class="avatar-actions">
          <button
            mat-button
            type="button"
            [disabled]="savingAvatar()"
            (click)="fileInput.click()"
          >
            <mat-icon>upload</mat-icon>
            {{ avatarUrl() ? 'Change photo' : 'Upload photo' }}
          </button>
          @if (avatarUrl()) {
            <button
              mat-button
              type="button"
              [disabled]="savingAvatar()"
              (click)="removePhoto()"
            >
              <mat-icon>delete</mat-icon>
              Remove
            </button>
          }
          <input
            #fileInput
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            (change)="onFilePicked($event)"
          />
        </div>
        @if (avatarError()) {
          <p class="error" role="alert">{{ avatarError() }}</p>
        }

        <form (ngSubmit)="saveName()">
          <mat-form-field appearance="outline">
            <mat-label>Display name</mat-label>
            <input
              matInput
              [(ngModel)]="name"
              name="displayName"
              maxlength="60"
              [disabled]="savingName()"
            />
            <mat-hint>Shown in the sidebar and on your avatar.</mat-hint>
          </mat-form-field>
          @if (nameDirty()) {
            <div class="row-actions">
              <button mat-flat-button type="submit" [disabled]="savingName()">
                {{ savingName() ? 'Saving...' : 'Save name' }}
              </button>
              <button mat-button type="button" (click)="resetName()">
                Cancel
              </button>
            </div>
          }
        </form>
      </section>

      <section class="card" aria-labelledby="signin-title">
        <h2 id="signin-title">Sign-in details</h2>
        <p class="section-lead">
          These are your keys to Fincodi. They stay as they are for now.
        </p>

        <div class="fact">
          <span class="fact-label">Email</span>
          <span class="fact-value">{{ user()?.email }}</span>
          <span class="fact-note">Your sign-in name. It cannot change here.</span>
        </div>

        <div class="fact">
          <span class="fact-label">Password</span>
          <span class="fact-value password">
            {{ showPassword() ? 'Not stored on this device' : '••••••••••' }}</span>
          <button
            mat-icon-button
            type="button"
            class="password-toggle"
            (click)="showPassword.set(!showPassword())"
            [attr.aria-pressed]="showPassword()"
            [attr.aria-label]="showPassword() ? 'Hide password state' : 'Show password state'"
          >
            <mat-icon>{{ showPassword() ? 'visibility_off' : 'visibility' }}</mat-icon>
          </button>
          <span class="fact-note">
            The real password is checked on the server and never shown. A
            change-password screen comes in a later update.
          </span>
        </div>
      </section>

      <section class="card" aria-labelledby="appearance-title">
        <h2 id="appearance-title">Appearance</h2>
        <p class="section-lead">Pick how Fincodi looks. More themes later.</p>

        <div class="theme-grid" role="radiogroup" aria-label="Color theme">
          @for (t of themes; track t) {
            <button
              type="button"
              class="theme-card"
              role="radio"
              [attr.aria-checked]="theme.theme() === t"
              [class.selected]="theme.theme() === t"
              (click)="pickTheme(t)"
            >
              <span class="swatch" [attr.data-theme]="t" aria-hidden="true">
                <span class="sw-bg">
                  <span class="sw-side"></span>
                  <span class="sw-main">
                    <span class="sw-line"></span>
                    <span class="sw-line short"></span>
                    <span class="sw-pill"></span>
                  </span>
                </span>
              </span>
              <span class="theme-row">
                <span class="theme-name">{{
                  t === 'light' ? 'Light' : 'Dark'
                }}</span>
                <mat-icon class="check">{{ theme.theme() === t ? 'check_circle' : 'radio_button_unchecked' }}</mat-icon>
              </span>
            </button>
          }
        </div>
        @if (themeError()) {
          <p class="error" role="alert">{{ themeError() }}</p>
        }
      </section>

      <section class="card" aria-labelledby="danger-title">
        <h2 id="danger-title">Session</h2>
        <p class="section-lead">End this session on this device.</p>
        <button mat-button class="signout" type="button" (click)="signOut()">
          <mat-icon>logout</mat-icon>
          Sign out
        </button>
      </section>
    </div>
  `,
  styles: [
    `
      .page {
        display: flex;
        flex-direction: column;
        gap: 18px;
        max-width: 640px;
      }
      @media(min-width:1100px) {
        .page {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));max-width:none;align-items:start;gap:20px}
      }
      .card {
        background: var(--fd-surface);
        border: 1px solid var(--fd-line);
        border-radius: 20px;
        padding: 22px 24px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      h2 {
        margin: 0;
        font:650 22px/1.2 var(--fd-font-display);letter-spacing:-.035em;
      }
      .section-lead {
        margin: -6px 0 2px;
        color: var(--fd-ink-soft);
        font-size: 0.9rem;
      }
      .avatar-row {
        display: flex;
        gap: 16px;
        align-items: center;
      }
      .avatar {
        flex: none;
        width: 64px;
        height: 64px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        background: var(--fd-pine);
        color: var(--fd-on-pine);
        font-family: var(--fd-font-display);
        font-size: 1.4rem;
        border: 1px solid color-mix(in srgb, var(--fd-on-pine) 20%, transparent);
      }
      img.avatar {
        object-fit: cover;
      }
      .avatar-actions {
        display: flex;
        gap: 4px;
        flex-wrap: wrap;
      }
      .avatar-copy p {
        margin: 2px 0 0;
        color: var(--fd-ink-soft);
        font-size: 0.88rem;
      }
      form {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      mat-form-field {
        width: 100%;
      }
      .row-actions {
        display: flex;
        gap: 8px;
      }
      .fact {
        display: grid;
        grid-template-columns: 96px 1fr auto;
        align-items: center;
        gap: 4px 12px;
        padding: 10px 0;
        border-bottom: 1px solid var(--fd-line);
      }
      .fact:last-child {
        border-bottom: none;
      }
      .fact-label {
        font-weight: 600;
        font-size: 0.9rem;
      }
      .fact-value {
        font-family: var(--fd-font-body);
        letter-spacing: 0.02em;
        overflow-wrap: anywhere;
      }
      .fact-note {
        grid-column: 2 / 4;
        color: var(--fd-ink-soft);
        font-size: 0.82rem;
      }
      .theme-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }
      .theme-card {
        position: relative;
        border: 1px solid var(--fd-line-strong);
        border-radius: var(--mat-sys-corner-medium);
        background: var(--fd-surface);
        padding: 8px;
        cursor: pointer;
        text-align: left;
        display: flex;
        flex-direction: column;
        gap: 8px;
        font: inherit;
        color: inherit;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      }
      .theme-card:hover {
        border-color: var(--fd-marigold);
      }
      .theme-card.selected {
        border-color: var(--fd-marigold);
        box-shadow: 0 0 0 1px var(--fd-marigold);
      }
      .swatch {
        display: block;
        border-radius: 8px;
        overflow: hidden;
        border: 1px solid color-mix(in srgb, var(--fd-line-strong) 60%, transparent);
      }
      .theme-card[data-theme],
      .swatch[data-theme] {
        --sw-bg: var(--fd-bg);
        --sw-surface: var(--fd-surface);
        --sw-ink: var(--fd-ink);
        --sw-accent: var(--fd-marigold);
      }
      .swatch[data-theme='dark'] {
        --sw-bg: #0f130e;
        --sw-surface: #161b15;
        --sw-ink: #e9e6d8;
        --sw-accent: #e6b45c;
      }
      .swatch[data-theme='light'] {
        --sw-bg: #f2efe7;
        --sw-surface: #fbf9f3;
        --sw-ink: #1d241d;
        --sw-accent: #d9a441;
      }
      .sw-bg {
        display: flex;
        height: 72px;
        background: var(--sw-bg);
        padding: 8px;
        gap: 6px;
      }
      .sw-side {
        flex: none;
        width: 18px;
        border-radius: 4px;
        background: var(--sw-surface);
      }
      .sw-main {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 5px;
        border-radius: 4px;
        background: var(--sw-surface);
        padding: 7px;
      }
      .sw-line {
        height: 5px;
        border-radius: 3px;
        background: color-mix(in srgb, var(--sw-ink) 35%, transparent);
      }
      .sw-line.short {
        width: 60%;
      }
      .sw-pill {
        margin-top: auto;
        height: 12px;
        width: 44px;
        border-radius: 6px;
        background: var(--sw-accent);
      }
      .theme-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 4px 2px;
      }
      .theme-name {
        font-weight: 600;
      }
      .check {
        font-size: 19px;
        width: 19px;
        height: 19px;
        color: var(--fd-marigold);
      }
      .error {
        margin: 0;
        color: var(--fd-brick);
        font-size: 0.88rem;
      }
      .signout {
        align-self: flex-start;
        color: var(--fd-brick);
      }
      .password-toggle {
        color: var(--fd-ink-soft);
      }
      @media (max-width: 560px) {
        .theme-grid {
          grid-template-columns: 1fr;
        }
        .fact {
          grid-template-columns: 72px 1fr auto;
        }
      }
    `,
  ],
})
export class Settings implements OnInit {
  private readonly users = inject(UsersApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly feedback = inject(Feedback);

  readonly theme = inject(ThemeService);
  readonly themes = THEMES;
  readonly user = this.auth.user;

  readonly name = signal(this.auth.user()?.displayName ?? '');
  readonly savedName = signal(this.auth.user()?.displayName ?? '');
  readonly savingName = signal(false);
  readonly showPassword = signal(false);
  readonly themeError = signal<string | null>(null);
  readonly avatarUrl = signal<string | null>(null);
  readonly savingAvatar = signal(false);
  readonly avatarError = signal<string | null>(null);

  readonly nameDirty = computed(() => this.name().trim() !== this.savedName());
  readonly initials = computed(() => {
    const parts = this.name().trim().split(/\s+/).filter(Boolean);
    return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');
  });

  ngOnInit(): void {
    // The auth user already knows whether a picture exists; the bytes are
    // fetched through the auth interceptor into an object URL.
    void this.loadAvatar(this.user()?.avatarUrl !== null && this.user()?.avatarUrl !== undefined);
  }

  resetName(): void {
    this.name.set(this.savedName());
  }

  async onFilePicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.savingAvatar.set(true);
    this.avatarError.set(null);
    try {
      const saved = await firstValueFrom(this.users.uploadAvatar(file));
      this.applyAvatar(saved);
      this.feedback.notice('Photo saved');
    } catch (err) {
      this.avatarError.set(
        err instanceof HttpErrorResponse && err.status === 0
          ? 'You seem offline. Try again when the connection is back.'
          : 'That photo could not be saved. Try a JPG, PNG or WebP under 2 MB.',
      );
    } finally {
      this.savingAvatar.set(false);
    }
  }

  async removePhoto(): Promise<void> {
    this.savingAvatar.set(true);
    this.avatarError.set(null);
    try {
      const saved = await firstValueFrom(this.users.removeAvatar());
      this.applyAvatar(saved);
      this.feedback.notice('Photo removed');
    } catch {
      this.avatarError.set('The photo could not be removed. Try again.');
    } finally {
      this.savingAvatar.set(false);
    }
  }

  private applyAvatar(saved: { avatarUrl: string | null }): void {
    // The sidebar reads the auth user, so the picture there changes with
    // the settings page without a reload.
    this.auth.user.update((u) => (u ? { ...u, avatarUrl: saved.avatarUrl } : u));
    void this.loadAvatar(saved.avatarUrl !== null);
  }

  /** Loads the avatar bytes into an object URL, or falls back to the initial. */
  private async loadAvatar(hasAvatar: boolean): Promise<void> {
    if (!hasAvatar) {
      this.revokeAvatar();
      this.avatarUrl.set(null);
      return;
    }
    try {
      const url = await this.users.avatarBlobUrl();
      this.revokeAvatar();
      this.avatarUrl.set(url);
    } catch {
      // A missing or undeliverable picture degrades to the initial; the
      // upload and remove actions still work.
      this.avatarUrl.set(null);
    }
  }

  private revokeAvatar(): void {
    const current = this.avatarUrl();
    if (current) {
      URL.revokeObjectURL(current);
    }
  }

  async saveName(): Promise<void> {
    const displayName = this.name().trim();
    if (!displayName || this.savingName()) {
      return;
    }
    this.savingName.set(true);
    try {
      const saved = await firstValueFrom(
        this.users.update({ displayName }),
      );
      this.savedName.set(saved.displayName ?? displayName);
      this.auth.user.update((u) =>
        u ? { ...u, displayName: saved.displayName ?? displayName } : u,
      );
      this.feedback.notice('Name saved');
    } catch (err) {
      this.feedback.notice(
        err instanceof HttpErrorResponse && err.status === 0
          ? 'You seem offline. Try again when the connection is back.'
          : 'The name could not be saved. Try again in a moment.',
      );
    } finally {
      this.savingName.set(false);
    }
  }

  async pickTheme(value: Theme): Promise<void> {
    this.theme.set(value);
    this.themeError.set(null);
    try {
      await firstValueFrom(this.users.update({ theme: value }));
    } catch (err) {
      // The choice is local and works offline; the server copy catches up on
      // the next change or sign-in, so a failure is only noted.
      this.themeError.set(
        err instanceof HttpErrorResponse && err.status === 0
          ? 'Saved on this device. It will sync when you are online.'
          : 'Saved on this device. The account copy could not be updated.',
      );
    }
  }

  signOut(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}

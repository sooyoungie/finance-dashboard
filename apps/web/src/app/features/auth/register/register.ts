import { Component, inject, signal } from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../../core/auth/auth.service';
import { Onboarding } from '../../../core/onboarding';

@Component({
  selector: 'app-register',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatProgressSpinnerModule,
  ],
  template: `
    <div class="auth">
      <aside class="auth-brand">
        <img
          class="auth-lockup"
          src="brand/logo-reverse.svg"
          alt="Fincodi. A calmer ledger."
          width="216"
          height="58"
        />
        <div>
          <p class="auth-statement">A clear ledger is a quiet mind.</p>
          <span class="auth-rule" aria-hidden="true"></span>
        </div>
      </aside>

      <section class="auth-panel" id="main" tabindex="-1">
        <div class="auth-form">
          <h1 class="auth-title">Create your account</h1>
          <p class="auth-sub">Accounts, budgets and goals in one place.</p>
          <form [formGroup]="form" (ngSubmit)="submit()">
            <mat-form-field appearance="outline">
              <mat-label>Display name</mat-label>
              <input matInput formControlName="displayName" autocomplete="name" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Email</mat-label>
              <input
                matInput
                type="email"
                formControlName="email"
                autocomplete="email"
              />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Password</mat-label>
              <input
                matInput
                type="password"
                formControlName="password"
                autocomplete="new-password"
              />
              <mat-hint>At least 8 characters</mat-hint>
            </mat-form-field>
            @if (error()) {
              <p class="auth-error">{{ error() }}</p>
            }
            <button
              mat-flat-button
              class="auth-submit"
              type="submit"
              [disabled]="form.invalid || loading()"
            >
              @if (loading()) {
                <mat-spinner diameter="20" />
              } @else {
                Create account
              }
            </button>
          </form>
          <p class="auth-alt">
            Already registered? <a routerLink="/login">Sign in</a>
          </p>
        </div>
      </section>
    </div>
  `,
})
export class Register {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly onboarding = inject(Onboarding);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = this.fb.group({
    displayName: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  submit(): void {
    if (this.form.invalid || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.auth.register(this.form.getRawValue()).subscribe({
      // A fresh account has nowhere to put a transaction yet. The welcome
      // screen is the first stop when this browser has not seen it; once the
      // flag is set, registration goes straight to account setup as before.
      next: () => {
        // The stored state belongs to the last account on this browser, not
        // to the new one, so it must not decide where this account lands.
        this.onboarding.reset();
        if (this.onboarding.hasSeenWelcome()) {
          void this.router.navigate(['/accounts'], { queryParams: { add: 1 } });
        } else {
          void this.router.navigate(['/welcome']);
        }
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(err.error?.message ?? 'Registration failed');
        this.loading.set(false);
      },
    });
  }
}

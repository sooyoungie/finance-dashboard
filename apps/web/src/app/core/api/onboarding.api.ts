import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { OnboardingState } from '../onboarding';

@Injectable({ providedIn: 'root' })
export class OnboardingApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/onboarding`;

  get(): Observable<OnboardingState> {
    return this.http.get<OnboardingState>(this.base);
  }

  update(state: Partial<OnboardingState>): Observable<OnboardingState> {
    return this.http.put<OnboardingState>(this.base, state);
  }
}

import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MatCardModule } from '@angular/material/card';

@Component({
  selector: 'app-placeholder',
  imports: [MatCardModule],
  template: `
    <mat-card>
      <mat-card-content>
        <h2>{{ title }}</h2>
        <p>This section arrives in a later phase.</p>
      </mat-card-content>
    </mat-card>
  `,
})
export class Placeholder {
  private readonly route = inject(ActivatedRoute);
  readonly title = (this.route.snapshot.data['title'] as string) ?? 'Coming soon';
}

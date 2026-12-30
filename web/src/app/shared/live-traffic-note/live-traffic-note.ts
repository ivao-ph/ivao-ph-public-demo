import { Component, computed, inject, input, signal } from '@angular/core';

import { AdminAuthService } from '../../services/admin-auth.service';
import { AirportTrafficService } from '../../services/airport-traffic.service';
import { buildSubmitErrorMessage } from '../submit-error-utils';

/** The line under a live map: how fresh the traffic is, and a new IVAO log-in when the names need one. */
@Component({
  selector: 'app-live-traffic-note',
  standalone: true,
  template: `
    <p [class.is-error]="error()">
      @if (error()) {
        {{ error() }}
        @if (traffic() && !pageError()) {
          The traffic shown may be old.
        }
      } @else {
        {{ text() }}
      }
      @if (traffic()?.ivaoLoginEnded) {
        <span>
          {{ loginError() || 'Your IVAO log-in has ended, so names are missing.' }}
          <button type="button" (click)="logIn()">Log in with IVAO again</button>
        </span>
      }
    </p>
  `,
  styles: `
    p {
      margin: 0;
      color: var(--c-slate-500);
      font-size: 0.88rem;
    }

    p.is-error {
      color: var(--c-danger);
    }

    span {
      display: block;
      margin-top: 0.5rem;
    }

    button {
      padding: 0;
      border: 0;
      background: none;
      color: var(--c-link);
      font: inherit;
      font-weight: 600;
      text-decoration: underline;
      cursor: pointer;
    }
  `,
})
export class LiveTrafficNoteComponent {
  private readonly live = inject(AirportTrafficService);
  private readonly auth = inject(AdminAuthService);

  readonly text = input.required<string>();
  /** Where IVAO's log-in page leads back to. */
  readonly returnPath = input.required<string>();
  /** A problem of the page itself, shown when the traffic has none. */
  readonly pageError = input('');

  readonly traffic = this.live.traffic;
  readonly error = computed(() => this.live.error() || this.pageError());
  readonly loginError = signal('');

  logIn(): void {
    this.loginError.set('');
    this.auth.startIvaoLogin(null, this.returnPath()).subscribe({
      error: (error) =>
        this.loginError.set(
          buildSubmitErrorMessage(error, { fallbackMessage: 'IVAO is not available right now. Please try again.' }),
        ),
    });
  }
}

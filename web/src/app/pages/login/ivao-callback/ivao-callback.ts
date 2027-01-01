import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { timeout } from 'rxjs';

import { AdminAuthService, PendingIvaoLogin } from '../../../services/admin-auth.service';
import { BoardingPassComponent } from '../../../shared/boarding-pass/boarding-pass';
import { SkyBackdropComponent } from '../../../shared/sky-backdrop/sky-backdrop';
import { NETWORK_UNAVAILABLE_MESSAGE } from '../../../shared/submit-error-utils';

interface LoginFailure {
  title: string;
  message: string;
  /** Not an error, such as a log-in the person cancelled. */
  isNotice?: boolean;
}

/** The server asks IVAO twice, each with its own time limit. */
const LOGIN_TIMEOUT_MS = 25000;

/** Titles of the server's refusals, by their code; the server sends the message. */
const FAILURE_TITLES: Record<string, string> = {
  IVAO_NOT_REGISTERED: 'Account not registered',
  IVAO_ACCOUNT_DISABLED: 'Account disabled',
  IVAO_DIFFERENT_VID: 'Different IVAO account',
  IVAO_LOGIN_EXPIRED: 'Log-in expired',
  IVAO_UNAVAILABLE: 'IVAO cannot be reached',
};

/** /login/ivao: IVAO's log-in page sends the browser back here, and the server decides whether the VID may enter. */
@Component({
  selector: 'app-ivao-callback',
  standalone: true,
  imports: [SkyBackdropComponent, BoardingPassComponent],
  templateUrl: './ivao-callback.html',
  styleUrl: '../login.css',
})
export class IvaoCallbackComponent {
  private readonly authService = inject(AdminAuthService);
  private readonly router = inject(Router);
  private readonly pending = this.authService.takePendingIvaoLogin();

  private readonly pass = viewChild.required(BoardingPassComponent);

  readonly failure = signal<LoginFailure | null>(null);
  /** Somebody already signed in (with the password, or before) stays so when this log-in fails. */
  readonly isSignedIn = this.authService.ensureActiveSession();
  readonly subtitle = computed(() => {
    if (!this.failure()) {
      return 'Signing you in with IVAO.';
    }
    return this.isSignedIn ? 'The IVAO log-in did not work.' : 'You are not signed in.';
  });

  constructor() {
    inject(Title).setTitle('IVAO Philippines - Log In');
    const answer = inject(ActivatedRoute).snapshot.queryParamMap;
    // The one-time code does not stay in the address bar or the browser's history.
    inject(Location).replaceState('/login/ivao');
    this.receive(answer.get('code'), answer.get('state'), answer.get('error'));
  }

  goBack(): void {
    void this.router.navigateByUrl(this.isSignedIn ? (this.pending?.returnPath ?? '/home') : '/login');
  }

  private receive(code: string | null, state: string | null, error: string | null): void {
    if (error === 'access_denied') {
      this.failure.set({
        title: 'Log-in cancelled',
        message: "The log-in was cancelled on IVAO's page.",
        isNotice: true,
      });
      return;
    }
    if (error) {
      this.failure.set({ title: 'Log-in refused', message: 'IVAO did not accept the log-in. Please try again.' });
      return;
    }
    // Only an answer to a log-in that this browser started is accepted.
    if (!code || !this.pending || state !== this.pending.state) {
      this.failure.set({
        title: 'Log-in not completed',
        message: 'This log-in was not started in this browser tab, or it was already used. Please try again.',
      });
      return;
    }
    this.signIn(code, this.pending);
  }

  private signIn(code: string, pending: PendingIvaoLogin): void {
    this.authService
      .completeIvaoLogin(code, pending)
      .pipe(timeout(LOGIN_TIMEOUT_MS))
      .subscribe({
        // Signed in: the ticket's strip is torn off, then the page opens.
        next: () => this.pass().tearOff(() => void this.router.navigateByUrl(pending.returnPath, { replaceUrl: true })),
        error: (error: unknown) => this.failure.set(this.toFailure(error)),
      });
  }

  private toFailure(error: unknown): LoginFailure {
    const answer = error instanceof HttpErrorResponse ? error.error : null;
    const title = FAILURE_TITLES[answer?.code];
    return title
      ? { title, message: answer.message }
      : { title: 'Unable to log in', message: NETWORK_UNAVAILABLE_MESSAGE };
  }
}

import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, ElementRef, HostListener, NgZone, ViewChild, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { TimeoutError, finalize, timeout } from 'rxjs';

import { AdminAuthService } from '../../services/admin-auth.service';
import { BoardingPassComponent } from '../../shared/boarding-pass/boarding-pass';
import {
  getServerStatusMessage,
  NETWORK_UNAVAILABLE_MESSAGE,
  NOT_FOUND_MESSAGE,
} from '../../shared/submit-error-utils';
import { PopupMessageComponent } from '../../shared/popup/popup-message';
import { SkyBackdropComponent } from '../../shared/sky-backdrop/sky-backdrop';

const VID_PATTERN = /^\d{3,10}$/;
/** The built-in Administrator: the one account that logs in with a password instead of with IVAO. */
const ADMIN_LOGIN = 'admin';
const PASSWORD_NOT_SET_CODE = 'PASSWORD_NOT_SET';
const PASSWORD_DECRYPTION_FAILED_CODE = 'PASSWORD_DECRYPTION_FAILED';
const PASSWORD_DECRYPTION_ERROR = 'unsupported state or unable to authenticate data';
const PASSWORD_NOT_VERIFIED_MESSAGE =
  'Your password could not be verified. Please ask an administrator to reset your password, then try again.';

/** Log In: a VID leads to IVAO's own log-in page; "admin" shows a password field instead. */
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [PopupMessageComponent, CommonModule, ReactiveFormsModule, SkyBackdropComponent, BoardingPassComponent],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class LoginComponent {
  private static readonly LOGIN_REQUEST_TIMEOUT_MS = 10000;
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AdminAuthService);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly ngZone = inject(NgZone);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);

  readonly form = this.fb.nonNullable.group({
    login_vid: [''],
    login_password: [''],
  });

  @ViewChild('passwordInput') private passwordInput?: ElementRef<HTMLInputElement>;

  /** The message under a field; empty while it is fine. */
  vidError = '';
  passwordError = '';
  isPasswordShown = false;
  isLoading = false;
  isCheckingSession = true;
  feedbackMessage = '';
  isSuccess = false;
  isPasswordPeekActive = false;

  constructor() {
    this.title.setTitle('IVAO Philippines - Log In');

    // A changed VID starts over: the password field belongs to "admin" only.
    this.form.controls.login_vid.valueChanges.subscribe(() => {
      this.vidError = '';
      if (this.isPasswordShown) {
        this.isPasswordShown = false;
        this.isPasswordPeekActive = false;
        this.passwordError = '';
        this.form.controls.login_password.reset();
      }
    });
    this.form.controls.login_password.valueChanges.subscribe(() => (this.passwordError = ''));

    this.authService.revalidateSession(true).subscribe((isValid) => {
      if (isValid) {
        // Defer past the initial navigation: this can emit while the login route is still activating,
        // where a router.navigate() may be dropped and leave the loading overlay stuck.
        setTimeout(() => {
          this.ngZone.run(() => {
            this.router.navigate(['/home'], { replaceUrl: true }).then((navigated) => {
              if (!navigated) {
                this.showLoginForm();
              }
            });
          });
        });
        return;
      }

      this.showLoginForm();
    });
  }

  private showLoginForm(): void {
    this.ngZone.run(() => {
      this.isCheckingSession = false;
      this.changeDetectorRef.markForCheck();
    });
  }

  submit(): void {
    if (this.isLoading) {
      return;
    }

    const vid = this.form.controls.login_vid.value.trim();
    if (vid.toLowerCase() === ADMIN_LOGIN) {
      this.submitAdmin();
      return;
    }

    if (!VID_PATTERN.test(vid)) {
      this.vidError = vid ? 'Enter a valid IVAO VID.' : 'IVAO VID is required.';
      return;
    }

    this.setLoading(true);
    this.setFeedbackMessage('', false);
    this.authService
      .startIvaoLogin(vid)
      .pipe(timeout(LoginComponent.LOGIN_REQUEST_TIMEOUT_MS))
      .subscribe({
        // On success the browser is leaving for IVAO's page, so the page stays busy.
        error: (error: unknown) => {
          this.setLoading(false);
          this.showLoginError(error);
        },
      });
  }

  /** The browser's Back button can bring this page back as it was left: still busy. */
  @HostListener('window:pageshow', ['$event'])
  onPageShow(event: PageTransitionEvent): void {
    if (event.persisted) {
      this.setLoading(false);
    }
  }

  /** Demo only: logs in as the made-up user. */
  tryDemo(): void {
    this.authService.login('', '').subscribe(() => void this.router.navigate(['/home']));
  }

  private submitAdmin(): void {
    if (!this.isPasswordShown) {
      this.isPasswordShown = true;
      this.changeDetectorRef.detectChanges();
      this.passwordInput?.nativeElement.focus();
      return;
    }

    const password = this.form.controls.login_password.value;
    if (!password) {
      this.passwordError = 'Password is required.';
      return;
    }

    this.setLoading(true);
    this.setFeedbackMessage('', false);
    this.authService
      .login(ADMIN_LOGIN, password)
      .pipe(
        timeout(LoginComponent.LOGIN_REQUEST_TIMEOUT_MS),
        finalize(() => {
          this.setLoading(false);
        }),
      )
      .subscribe({
        next: () => {
          this.ngZone.run(() => {
            this.router.navigate(['/home']);
          });
        },
        error: (error: unknown) => this.showLoginError(error),
      });
  }

  private showLoginError(error: unknown): void {
    if (error instanceof TimeoutError) {
      this.setFeedbackMessage('Login request timed out. Please check your connection and try again.', false);
      return;
    }

    if (!(error instanceof HttpErrorResponse)) {
      this.setFeedbackMessage('Unable to log in right now. Please try again.', false);
      return;
    }

    if (error.error?.code === PASSWORD_DECRYPTION_FAILED_CODE) {
      this.setFeedbackMessage(PASSWORD_NOT_VERIFIED_MESSAGE, false);
      return;
    }

    if (error.error?.code === PASSWORD_NOT_SET_CODE) {
      this.ngZone.run(() => {
        this.router.navigate(['/set-password'], {
          fragment: `token=${encodeURIComponent(error.error.setup_token)}`,
        });
      });
      return;
    }

    this.setFeedbackMessage(this.buildLoginErrorMessage(error), false);
  }

  activatePasswordPeek(event: PointerEvent): void {
    event.preventDefault();
    this.isPasswordPeekActive = true;

    const target = event.currentTarget as HTMLElement | null;
    if (target && typeof target.setPointerCapture === 'function') {
      try {
        target.setPointerCapture(event.pointerId);
      } catch {
        // Ignore capture failures on unsupported browsers/devices.
      }
    }
  }

  deactivatePasswordPeek(): void {
    this.isPasswordPeekActive = false;
  }

  onPasswordPeekKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }

    event.preventDefault();
    this.isPasswordPeekActive = true;
  }

  onPasswordPeekKeyup(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }

    event.preventDefault();
    this.isPasswordPeekActive = false;
  }

  private buildLoginErrorMessage(error: HttpErrorResponse): string {
    const serverStatusMessage = getServerStatusMessage(error.status);
    if (serverStatusMessage) {
      return serverStatusMessage;
    }

    const rawError = error.error;
    const backendMessage =
      typeof rawError === 'string' ? this.extractHtmlErrorMessage(rawError) : String(rawError?.message || '').trim();

    if (backendMessage) {
      const normalizedMessage = backendMessage.toLowerCase();

      if (normalizedMessage.includes(PASSWORD_DECRYPTION_ERROR)) {
        return PASSWORD_NOT_VERIFIED_MESSAGE;
      } else if (normalizedMessage.includes('failed to fetch')) {
        return NETWORK_UNAVAILABLE_MESSAGE;
      } else if (normalizedMessage.includes('cannot post') && normalizedMessage.includes('/api/admin-auth/login')) {
        return 'Unable to authenticate. Please try again.';
      } else {
        return backendMessage;
      }
    } else if (error.status === 0) {
      return NETWORK_UNAVAILABLE_MESSAGE;
    } else if (error.status === 401 || error.status === 403) {
      return 'Invalid login credentials.';
    } else if (error.status === 404) {
      return NOT_FOUND_MESSAGE;
    } else {
      return 'Unable to log in right now. Please try again.';
    }
  }

  private extractHtmlErrorMessage(rawError: string): string {
    const trimmedError = rawError.trim();
    const preMatch = trimmedError.match(/<pre\b[^>]*>([\s\S]*?)<\/pre>/i);

    if (!preMatch) {
      // Full HTML pages (e.g. nginx 502 Bad Gateway) are not user-friendly; fall back to status-based messages.
      return /^<(!doctype|html)\b/i.test(trimmedError) ? '' : trimmedError;
    }

    const template = document.createElement('template');
    template.innerHTML = preMatch[1];
    return (template.content.textContent || '').trim();
  }

  private setLoading(isLoading: boolean): void {
    this.ngZone.run(() => {
      this.isLoading = isLoading;
      this.changeDetectorRef.markForCheck();
    });
  }

  private setFeedbackMessage(message: string, success: boolean): void {
    this.ngZone.run(() => {
      this.feedbackMessage = message;
      this.isSuccess = success;
      this.changeDetectorRef.markForCheck();
    });
  }
}

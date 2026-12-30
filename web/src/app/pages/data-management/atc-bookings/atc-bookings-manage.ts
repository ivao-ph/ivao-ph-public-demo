import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { PlaceholderBannerDataManagementComponent } from '../../../placeholders/banner/placeholder-banner-data-management';
import { AdminAuthService } from '../../../services/admin-auth.service';
import { injectCurrentPage } from '../../../shared/page-titles';
import { PopupMessageComponent } from '../../../shared/popup/popup-message';
import { buildSubmitErrorMessage } from '../../../shared/submit-error-utils';
import {
  AtcBooking,
  failedDaysText,
  matchesSearch,
  nextPosts,
  phtClock,
  phtDateTime,
  timeLabel,
  toBookingRow,
  zuluOf,
} from './atc-bookings-format';

const ATC_BOOKINGS_API = `${environment.apiUrl.replace(/\/$/, '')}/data-management/atc-bookings`;
/** Keep in step with MAX_SEND_TIMES of the backend. */
const MAX_SEND_TIMES = 6;
const NEXT_POSTS_SHOWN = 3;
const DEFAULT_DAYS = 7;
/** Remembers the clock choice in this browser. */
const CLOCK_KEY = 'ivao_atc_bookings_clock_v1';

function readClockChoice(): boolean {
  try {
    return localStorage.getItem(CLOCK_KEY) === '12h';
  } catch {
    return false;
  }
}

type BookingRange = 'upcoming' | 'past';

interface BookingsResponse {
  bookings: AtcBooking[];
  updated_at: string;
  failed_days: string[];
}

interface DiscordPreview {
  message: {
    title: string;
    period: string;
    days: {
      label: string;
      entries: { position: string; station: string; times: string; controller: string; type: string }[];
    }[];
  };
  booking_count: number;
  post_count: number;
  blocked_reason: string | null;
  cooldown_seconds: number;
  /** The built-in "admin" account may send a test (the server checks it again). */
  test_allowed?: boolean;
}

interface SendResponse {
  booking_count: number;
  complete: boolean;
  cooldown_seconds: number;
}

interface AutoSendSettings {
  is_active: boolean;
  send_times: string[];
  days: number;
  send_when_empty: boolean;
}

interface AutoSendResponse extends AutoSendSettings {
  /** Only when it is not MAX_SEND_TIMES (the public demo allows fewer). */
  max_times?: number;
  /** False only in the public demo, for a visitor who may not send: the sending buttons are left out. */
  can_send?: boolean;
  last_result: 'sent' | 'partial' | 'empty' | 'failed' | 'missed' | null;
  last_problem: string;
  last_result_at: string | null;
}

/**
 * Data management page: the ATC bookings of the Philippines on the IVAO schedule, and their Discord posts (by button and
 * every day at chosen times).
 */
@Component({
  selector: 'app-atc-bookings-manage',
  standalone: true,
  imports: [PlaceholderBannerDataManagementComponent, PopupMessageComponent],
  templateUrl: './atc-bookings-manage.html',
  styleUrl: './atc-bookings-manage.css',
})
export class AtcBookingsManageComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AdminAuthService);

  readonly page = injectCurrentPage();
  readonly tabs: readonly { id: BookingRange; label: string }[] = [
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'past', label: 'Past 30 Days' },
  ];
  readonly daysChoices = [
    { days: 1, label: 'Today' },
    { days: 3, label: '3 days' },
    { days: 7, label: '7 days' },
    { days: 14, label: '14 days' },
  ];
  readonly timePresets = ['06:00', '08:00', '12:00', '18:00', '20:00', '22:00'];
  readonly zuluOf = zuluOf;

  /** Shown in a popup. */
  readonly error = signal('');
  readonly success = signal('');

  /** Moves on, so a booking turns to "Now" and "Ended" while the page is open. */
  private readonly now = signal(Date.now());

  /** Philippine times on a 12-hour clock; Zulu times are always 24-hour. */
  readonly is12h = signal(readClockChoice());

  readonly range = signal<BookingRange>('upcoming');
  readonly search = signal('');
  private readonly lists = {
    upcoming: signal<BookingsResponse | null>(null),
    past: signal<BookingsResponse | null>(null),
  };
  private readonly loading = { upcoming: signal(false), past: signal(false) };
  /** Why a list has nothing to show (in place of the table). */
  private readonly loadErrors = { upcoming: signal(''), past: signal('') };

  readonly list = computed(() => this.lists[this.range()]());
  readonly isLoading = computed(() => this.loading[this.range()]());
  readonly loadError = computed(() => this.loadErrors[this.range()]());
  readonly updatedAt = computed(() => {
    const list = this.list();
    return list ? `Updated ${phtClock(list.updated_at, this.is12h())} PHT` : '';
  });
  readonly failedDays = computed(() => failedDaysText(this.list()?.failed_days ?? []));
  readonly rows = computed(() =>
    (this.list()?.bookings ?? [])
      .map((booking) => toBookingRow(booking, this.now(), this.is12h()))
      .filter((row) => matchesSearch(row, this.search().trim())),
  );
  readonly emptyText = computed(() => {
    if (this.search().trim()) {
      return 'No bookings match your search.';
    }
    return this.range() === 'upcoming'
      ? 'No upcoming ATC bookings in the next 30 days.'
      : 'No ATC bookings in the past 30 days.';
  });

  /* The Send to Discord window */
  readonly sendOpen = signal(false);
  readonly sendDays = signal(DEFAULT_DAYS);
  readonly preview = signal<DiscordPreview | null>(null);
  readonly isPreviewLoading = signal(false);
  readonly previewError = signal('');
  readonly isSending = signal(false);
  /** Seconds before Send Now works again; 0 = ready. */
  readonly secondsLeft = signal(0);
  private previewRequest?: Subscription;
  private cooldownTimer?: ReturnType<typeof setInterval>;

  private readonly isReady = computed(() => !this.isSending() && !this.isPreviewLoading() && this.secondsLeft() === 0);
  readonly canSend = computed(() => this.isReady() && this.preview()?.blocked_reason === null);
  /** The Send Test button: only for the "admin" account, and also without bookings. */
  readonly canSendTest = computed(() => this.isReady() && this.preview()?.test_allowed === true);
  readonly sendLabel = computed(() => {
    if (this.isSending()) {
      return 'Sending...';
    }
    return this.secondsLeft() > 0 ? `Send Now (${this.secondsLeft()}s)` : 'Send Now';
  });
  readonly sendNote = computed(() => {
    const preview = this.preview();
    if (this.previewError() || !preview) {
      return this.previewError();
    }
    const { booking_count: bookings, post_count: posts, cooldown_seconds: seconds } = preview;
    const wait = seconds < 120 ? `${seconds} seconds` : `${Math.round(seconds / 60)} minutes`;
    return (
      preview.blocked_reason ??
      `${bookings} ${bookings === 1 ? 'booking' : 'bookings'}, ${posts} ${posts === 1 ? 'post' : 'posts'}. The button works again after ${wait}.`
    );
  });

  /* The Automatic Sending window */
  readonly autoSaved = signal<AutoSendResponse | null>(null);
  readonly autoOpen = signal(false);
  /** Until the first answer (or failure) the buttons keep their place without showing. */
  readonly isSendingKnown = signal(false);
  readonly isSendingAllowed = signal(true);
  /** What is chosen in the window; saved with Save Settings. */
  readonly autoDraft = signal<AutoSendSettings>({
    is_active: false,
    send_times: [],
    days: DEFAULT_DAYS,
    send_when_empty: false,
  });
  readonly isAutoLoading = signal(false);
  readonly isAutoSaving = signal(false);
  readonly customTime = signal('');
  readonly customTimes = computed(() => this.autoDraft().send_times.filter((time) => !this.timePresets.includes(time)));
  readonly maxTimes = computed(() => this.autoSaved()?.max_times ?? MAX_SEND_TIMES);
  readonly isTimesFull = computed(() => this.autoDraft().send_times.length >= this.maxTimes());
  /** Automatic sending is on, but at no time. */
  readonly isTimeMissing = computed(() => this.autoDraft().is_active && this.autoDraft().send_times.length === 0);
  readonly nextPosts = computed(() =>
    this.autoDraft().is_active
      ? nextPosts(this.autoDraft().send_times, this.now(), NEXT_POSTS_SHOWN, this.is12h())
      : [],
  );
  readonly lastPost = computed(() => {
    const saved = this.autoSaved();
    if (!saved?.last_result || !saved.last_result_at) {
      return 'None yet';
    }
    const results = {
      sent: 'Sent ✓',
      partial: 'Sent in part',
      empty: 'Skipped, there were no bookings',
      failed: 'Not sent',
      missed: 'Missed',
    };
    const problem = saved.last_problem ? `. ${saved.last_problem}` : '';
    return `${phtDateTime(saved.last_result_at, this.is12h())} PHT - ${results[saved.last_result]}${problem}`;
  });

  constructor() {
    const clock = setInterval(() => this.now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(clock);
      clearInterval(this.cooldownTimer);
      this.previewRequest?.unsubscribe();
    });
  }

  ngOnInit(): void {
    this.load('upcoming');
    this.load('past');
    this.loadAutoSend();
  }

  /** The number on a tab: all its bookings, whatever is searched. */
  countOf(range: BookingRange): number | null {
    return this.lists[range]()?.bookings.length ?? null;
  }

  openTab(range: BookingRange): void {
    this.range.set(range);
  }

  onTabKey(event: KeyboardEvent): void {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
      return;
    }
    event.preventDefault();
    const next = this.range() === 'upcoming' ? 'past' : 'upcoming';
    this.openTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  setClock(is12h: boolean): void {
    this.is12h.set(is12h);
    try {
      localStorage.setItem(CLOCK_KEY, is12h ? '12h' : '24h');
    } catch {
      // Not remembered, then.
    }
  }

  timeText(time: string): string {
    return timeLabel(time, this.is12h());
  }

  refresh(): void {
    this.load(this.range(), true);
  }

  private load(range: BookingRange, refresh = false): void {
    if (this.loading[range]()) {
      return;
    }
    this.loading[range].set(true);
    this.loadErrors[range].set('');
    this.http
      .get<BookingsResponse>(ATC_BOOKINGS_API, {
        headers: this.auth.getAdminApiHeaders(),
        params: { range, ...(refresh ? { refresh: true } : {}) },
      })
      .subscribe({
        next: (response) => {
          this.loading[range].set(false);
          this.now.set(Date.now());
          this.lists[range].set(response);
        },
        error: (error: HttpErrorResponse) => {
          this.loading[range].set(false);
          const message = this.errorMessage(error, 'Unable to load the ATC bookings.');
          // The bookings already on the page stay; without any, the reason takes their place.
          (this.lists[range]() ? this.error : this.loadErrors[range]).set(message);
        },
      });
  }

  openSend(): void {
    this.sendOpen.set(true);
    this.preview.set(null);
    this.loadPreview();
  }

  chooseSendDays(days: number): void {
    this.sendDays.set(days);
    this.loadPreview();
  }

  private loadPreview(): void {
    // The answer for days chosen earlier must not arrive after this one.
    this.previewRequest?.unsubscribe();
    this.isPreviewLoading.set(true);
    this.previewError.set('');
    this.previewRequest = this.http
      .get<DiscordPreview>(`${ATC_BOOKINGS_API}/discord-preview`, {
        headers: this.auth.getAdminApiHeaders(),
        params: { days: this.sendDays() },
      })
      .subscribe({
        next: (preview) => {
          this.isPreviewLoading.set(false);
          this.preview.set(preview);
        },
        error: (error: HttpErrorResponse) => {
          this.isPreviewLoading.set(false);
          this.preview.set(null);
          this.previewError.set(this.errorMessage(error, 'Unable to load the preview.'));
        },
      });
  }

  /** A test goes to the test channel, also without bookings, and is marked "TEST". */
  sendNow(isTest = false): void {
    if (!(isTest ? this.canSendTest() : this.canSend())) {
      return;
    }
    this.isSending.set(true);
    this.http
      .post<SendResponse>(
        `${ATC_BOOKINGS_API}/discord${isTest ? '/test' : ''}`,
        { days: this.sendDays() },
        { headers: this.auth.getAdminApiHeaders() },
      )
      .subscribe({
        next: ({ booking_count: count, complete, cooldown_seconds: seconds }) => {
          this.isSending.set(false);
          this.startCooldown(seconds);
          if (complete && isTest) {
            this.success.set('The test was posted to the Discord test channel.');
          } else if (complete) {
            this.success.set(`${count} ATC ${count === 1 ? 'booking was' : 'bookings were'} posted to Discord.`);
          } else {
            this.error.set('Discord accepted only a part of the list. Check the channel before sending again.');
          }
        },
        error: (error: HttpErrorResponse) => {
          this.isSending.set(false);
          // Somebody else pressed it a moment ago: the server says how long is left.
          const seconds = Number(error.error?.retry_after_seconds);
          if (error.status === 429 && seconds > 0) {
            this.startCooldown(seconds);
          }
          this.error.set(this.errorMessage(error, 'Unable to send the ATC bookings to Discord.'));
        },
      });
  }

  private startCooldown(seconds: number): void {
    clearInterval(this.cooldownTimer);
    const readyAt = Date.now() + seconds * 1000;
    this.secondsLeft.set(seconds);
    this.cooldownTimer = setInterval(() => {
      this.secondsLeft.set(Math.max(0, Math.ceil((readyAt - Date.now()) / 1000)));
      if (this.secondsLeft() === 0) {
        clearInterval(this.cooldownTimer);
      }
    }, 1000);
  }

  /** Reads the settings again first: another user, or an automatic post, may have changed them. */
  openAuto(): void {
    if (!this.isAutoLoading()) {
      this.loadAutoSend(true);
    }
  }

  private loadAutoSend(open = false): void {
    this.isAutoLoading.set(open);
    this.http
      .get<AutoSendResponse>(`${ATC_BOOKINGS_API}/auto-send`, { headers: this.auth.getAdminApiHeaders() })
      .subscribe({
        next: (settings) => {
          this.autoSaved.set(settings);
          this.isSendingKnown.set(true);
          this.isSendingAllowed.set(settings.can_send !== false);
          if (open) {
            this.isAutoLoading.set(false);
            this.customTime.set('');
            this.now.set(Date.now());
            this.autoDraft.set({
              is_active: settings.is_active,
              send_times: settings.send_times,
              days: settings.days,
              send_when_empty: settings.send_when_empty,
            });
            this.autoOpen.set(true);
          }
        },
        error: (error: HttpErrorResponse) => {
          this.isSendingKnown.set(true);
          // When the page opens, only the "On" mark is missing: no message for that.
          if (open) {
            this.isAutoLoading.set(false);
            this.error.set(this.errorMessage(error, 'Unable to load the automatic sending settings.'));
          }
        },
      });
  }

  changeAuto(change: Partial<AutoSendSettings>): void {
    this.autoDraft.update((draft) => ({ ...draft, ...change }));
  }

  setTime(time: string, chosen: boolean): void {
    const others = this.autoDraft().send_times.filter((item) => item !== time);
    this.changeAuto({ send_times: chosen ? [...others, time].sort() : others });
  }

  addCustomTime(event?: Event): void {
    event?.preventDefault();
    const time = this.customTime().slice(0, 5);
    if (!/^\d{2}:\d{2}$/.test(time) || this.isTimesFull()) {
      return;
    }
    this.setTime(time, true);
    this.customTime.set('');
  }

  saveAuto(): void {
    if (this.isAutoSaving() || this.isTimeMissing()) {
      return;
    }
    this.isAutoSaving.set(true);
    this.http
      .put<AutoSendResponse>(`${ATC_BOOKINGS_API}/auto-send`, this.autoDraft(), {
        headers: this.auth.getAdminApiHeaders(),
      })
      .subscribe({
        next: (settings) => {
          this.isAutoSaving.set(false);
          this.autoSaved.set(settings);
          this.autoOpen.set(false);
          this.success.set('Automatic sending settings saved.');
        },
        error: (error: HttpErrorResponse) => {
          this.isAutoSaving.set(false);
          this.error.set(this.errorMessage(error, 'Unable to save the automatic sending settings.'));
        },
      });
  }

  /** The server's own words when it cannot do it now (429 wait, 503 not set up), which the shared messages would hide. */
  private errorMessage(error: HttpErrorResponse, fallback: string): string {
    const message = error.error?.message;
    if ((error.status === 429 || error.status === 503) && typeof message === 'string' && message.trim()) {
      return message;
    }
    return buildSubmitErrorMessage(error, { fallbackMessage: fallback });
  }
}

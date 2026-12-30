import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { environment } from '../../../environments/environment';
import { PlaceholderBannerDataManagementComponent } from '../../placeholders/banner/placeholder-banner-data-management';
import { AdminAuthService } from '../../services/admin-auth.service';
import { AtcSessionLookupService } from '../../services/atc-session-lookup.service';
import { ATC_LOOKUP_HEADERS, MAX_LOOKUP_VIDS, toExportRows } from '../../shared/atc-lookup-format';
import { injectCurrentPage } from '../../shared/page-titles';
import { PopupMessageComponent } from '../../shared/popup/popup-message';
import { buildSubmitErrorMessage } from '../../shared/submit-error-utils';
import { TablePagination, TablePaginationComponent } from '../../shared/table-pagination/table-pagination';
import { TemplateImportExportService } from '../../shared/template-import-export.service';
import { phtClock, readClockChoice, saveClockChoice } from '../data-management/atc-bookings/atc-bookings-format';
import {
  AtcSessionsResponse,
  matchesSearch,
  periodText,
  sessionHeaders,
  simplify,
  toGroups,
  toSessionExportRows,
  toSessionRow,
  totalText,
} from './atc-sessions-format';

const ATC_SESSIONS_API = `${environment.apiUrl.replace(/\/$/, '')}/atc-lookup/sessions`;
const EXPORT_FAILED_MESSAGE = 'The file could not be created. Please try again.';

type SessionsView = 'detailed' | 'simplified';

/**
 * Data management page: every online session at the Philippine ATC positions, now and in the past, booked or not. The VID
 * Lookup button opens the search for the last ATC session of chosen VIDs.
 */
@Component({
  selector: 'app-atc-session-lookup',
  standalone: true,
  imports: [CommonModule, PlaceholderBannerDataManagementComponent, PopupMessageComponent, TablePaginationComponent],
  providers: [AtcSessionLookupService],
  templateUrl: './atc-session-lookup.html',
  styleUrls: ['../../styles/data-manage/styles-atc-tables.css', './atc-session-lookup.css'],
})
export class AtcSessionLookupComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AdminAuthService);
  private readonly files = inject(TemplateImportExportService);
  readonly lookup = inject(AtcSessionLookupService);
  readonly page = injectCurrentPage();

  /* The VID lookup */
  readonly lookupOpen = signal(false);
  readonly lookupHeaders = ATC_LOOKUP_HEADERS;
  readonly maxVids = MAX_LOOKUP_VIDS;

  /* The sessions table */
  readonly views: readonly { id: SessionsView; label: string }[] = [
    { id: 'simplified', label: 'Simplified' },
    { id: 'detailed', label: 'Detailed' },
  ];
  readonly pager = new TablePagination();
  readonly view = signal<SessionsView>('simplified');
  readonly isSimplified = computed(() => this.view() === 'simplified');
  /** Philippine times on a 12-hour clock; Zulu times are always 24-hour. */
  readonly is12h = signal(readClockChoice());
  readonly search = signal('');
  /** What is in the date fields; it applies with Search. */
  readonly fromDate = signal('');
  readonly toDate = signal('');
  private readonly appliedDates = signal<{ from: string; to: string }>({ from: '', to: '' });

  readonly list = signal<AtcSessionsResponse | null>(null);
  readonly isLoading = signal(false);
  /** Why there is no table. */
  readonly loadError = signal('');
  /** Shown in a popup. */
  readonly error = signal('');
  private request?: Subscription;

  private readonly groups = computed(() => {
    const list = this.list();
    const words = this.search().trim();
    const found = (list?.sessions ?? []).filter((session) => matchesSearch(session, words));
    const groups = toGroups(found, list?.updated_at ?? '');
    return this.isSimplified() ? simplify(groups) : groups;
  });
  readonly headers = computed(() => sessionHeaders(this.isSimplified()));
  readonly rows = computed(() => this.groups().map((group) => toSessionRow(group, this.is12h())));
  readonly total = computed(() => totalText(this.groups()));
  readonly period = computed(() => periodText(this.list()?.from_date ?? null, this.list()?.to_date ?? null));
  readonly updatedAt = computed(() => {
    const list = this.list();
    return list ? `Updated ${phtClock(list.updated_at, this.is12h())} PHT` : '';
  });
  readonly hasFilter = computed(() => {
    const { from, to } = this.appliedDates();
    return [from, to, this.fromDate(), this.toDate(), this.search()].some((value) => value !== '');
  });

  ngOnInit(): void {
    this.load();
  }

  toggleLookup(field: HTMLTextAreaElement): void {
    this.lookupOpen.update((open) => !open);
    if (this.lookupOpen()) {
      // The field can only be focused once it is shown.
      setTimeout(() => field.focus());
    }
  }

  /** Enter searches; Shift+Enter is not caught here, so it still starts a new line. */
  onEnter(event: Event, text: string): void {
    event.preventDefault();
    this.lookup.search(text);
  }

  onTabKey(event: KeyboardEvent): void {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
      return;
    }
    event.preventDefault();
    const next = this.isSimplified() ? 'detailed' : 'simplified';
    this.view.set(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  setClock(is12h: boolean): void {
    this.is12h.set(is12h);
    saveClockChoice(is12h);
  }

  searchDates(): void {
    const [from, to] = [this.fromDate(), this.toDate()];
    if (from && to && from > to) {
      this.error.set('The From date must not be later than the To date.');
      return;
    }
    this.appliedDates.set({ from, to });
    this.load();
  }

  /** Back to the past 30 days. */
  clearFilter(): void {
    const { from, to } = this.appliedDates();
    this.fromDate.set('');
    this.toDate.set('');
    this.search.set('');
    this.appliedDates.set({ from: '', to: '' });
    if (from || to) {
      this.load();
    }
  }

  refresh(): void {
    this.load(true);
  }

  private load(refresh = false): void {
    // The answer for dates chosen earlier must not arrive after this one.
    this.request?.unsubscribe();
    this.isLoading.set(true);
    this.loadError.set('');
    const { from, to } = this.appliedDates();
    this.request = this.http
      .get<AtcSessionsResponse>(ATC_SESSIONS_API, {
        headers: this.auth.getAdminApiHeaders(),
        params: {
          ...(from ? { from_date: from } : {}),
          ...(to ? { to_date: to } : {}),
          ...(refresh ? { refresh: true } : {}),
        },
      })
      .subscribe({
        next: (response) => {
          this.isLoading.set(false);
          this.list.set(response);
          this.pager.goTo(0);
        },
        error: (error: HttpErrorResponse) => {
          this.isLoading.set(false);
          const message = this.errorMessage(error);
          // The sessions already on the page stay; without any, the reason takes their place.
          (this.list() ? this.error : this.loadError).set(message);
        },
      });
  }

  exportSessions(type: 'xlsx' | 'csv'): Promise<void> {
    return this.export('sessions', type, toSessionExportRows(this.rows(), this.isSimplified()));
  }

  exportLookup(type: 'xlsx' | 'csv'): Promise<void> {
    return this.export('vids', type, toExportRows(this.lookup.rows()));
  }

  private async export(content: 'sessions' | 'vids', type: 'xlsx' | 'csv', rows: string[][]): Promise<void> {
    const fileName = `atc-session-lookup-demo-${content}-${this.files.getCurrentDateStamp()}.${type}`;
    if (type === 'csv') {
      // A spreadsheet would run a CSV value starting with = + - @ as a formula (an IVAO nickname is free text).
      this.files.downloadCsv(
        fileName,
        rows.map((row) => row.map((cell) => (/^[=+\-@]./.test(cell) ? `'${cell}` : cell))),
      );
      return;
    }
    try {
      await this.files.downloadXlsx(fileName, rows);
    } catch {
      this.error.set(EXPORT_FAILED_MESSAGE);
    }
  }

  /** The server's own words when it cannot do it now (429 too many, 503 not set up), which the shared messages would hide. */
  private errorMessage(error: HttpErrorResponse): string {
    const message = error.error?.message;
    if ((error.status === 429 || error.status === 503) && typeof message === 'string' && message.trim()) {
      return message;
    }
    return buildSubmitErrorMessage(error, { fallbackMessage: 'Unable to load the ATC sessions.' });
  }
}

import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { Subscription } from 'rxjs';

import { environment } from '../../../environments/environment';
import { PlaceholderBannerDataManagementComponent } from '../../placeholders/banner/placeholder-banner-data-management';
import { AdminAuthService } from '../../services/admin-auth.service';
import { MAX_LOOKUP_VIDS, parseVids } from '../../shared/atc-lookup-format';
import { injectCurrentPage } from '../../shared/page-titles';
import { PopupMessageComponent } from '../../shared/popup/popup-message';
import { buildSubmitErrorMessage } from '../../shared/submit-error-utils';
import { TablePagination, TablePaginationComponent } from '../../shared/table-pagination/table-pagination';
import { SortState, ariaSort, nextSort, sortIndicator } from '../../shared/table-sort';
import { TemplateImportExportService } from '../../shared/template-import-export.service';
import { phtClock, readClockChoice, saveClockChoice } from '../data-management/atc-bookings/atc-bookings-format';
import {
  AtcSessionsResponse,
  SessionColumn,
  matchesSearch,
  periodText,
  sessionHeaders,
  simplify,
  sortSessionRows,
  toGroups,
  toRowsWithoutSession,
  toSessionExportRows,
  toSessionRow,
  totalText,
} from './atc-sessions-format';

const ATC_LOOKUP_API = `${environment.apiUrl.replace(/\/$/, '')}/atc-lookup`;
const EXPORT_FAILED_MESSAGE = 'The file could not be created. Please try again.';

type SessionsView = 'detailed' | 'simplified';

/**
 * Data management page: every online session at the Philippine ATC positions, now and in the past, booked or not. The VID
 * Lookup button opens a search that shows chosen VIDs in the same table, at any ATC position.
 */
@Component({
  selector: 'app-atc-session-lookup',
  standalone: true,
  imports: [CommonModule, PlaceholderBannerDataManagementComponent, PopupMessageComponent, TablePaginationComponent],
  templateUrl: './atc-session-lookup.html',
  styleUrls: ['../../styles/data-manage/styles-atc-tables.css', './atc-session-lookup.css'],
})
export class AtcSessionLookupComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AdminAuthService);
  private readonly files = inject(TemplateImportExportService);
  readonly page = injectCurrentPage();

  /* The VID lookup */
  readonly lookupOpen = signal(false);
  readonly maxVids = MAX_LOOKUP_VIDS;
  /** The VIDs the table shows; empty for everybody at the Philippine positions. */
  readonly vids = signal<readonly string[]>([]);
  readonly isSearchingVids = signal(false);
  /** What was typed cannot be searched (shown under the field). */
  readonly inputError = signal('');
  /** What was typed that is not a VID. */
  readonly skipped = signal<readonly string[]>([]);
  /** The lookup needs a log-in with IVAO (the built-in admin has none, and it can end at IVAO). */
  readonly ivaoLoginRequired = signal(false);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  /* The sessions table */
  readonly views: readonly { id: SessionsView; label: string }[] = [
    { id: 'simplified', label: 'Simplified' },
    { id: 'detailed', label: 'Detailed' },
  ];
  readonly pager = new TablePagination(10);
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
  readonly isLookup = computed(() => this.vids().length > 0);
  readonly headers = computed(() => sessionHeaders(this.isSimplified(), this.isLookup()));
  private readonly pickedSort = signal<SortState<SessionColumn> | null>(null);
  /** The sort picked with the headings; it waits while its column is not in the table. */
  readonly sort = computed(() => {
    const sort = this.pickedSort();
    return sort && this.headers().includes(sort.column) ? sort : null;
  });
  readonly sortIndicator = sortIndicator;
  readonly ariaSort = ariaSort;
  readonly rows = computed(() => {
    const { sessions = [], members = [] } = this.list() ?? {};
    const byVid = new Map(members.map((member) => [member.vid, member]));
    const rows = [
      ...this.groups().map((group) => toSessionRow(group, this.is12h(), byVid.get(group.vid))),
      ...toRowsWithoutSession(members, sessions, this.search().trim()),
    ];
    return sortSessionRows(rows, this.sort());
  });
  readonly total = computed(() => totalText(this.groups()));
  readonly period = computed(() =>
    periodText(this.list()?.from_date ?? null, this.list()?.to_date ?? null, this.isLookup()),
  );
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
    this.searchVids(text);
  }

  /** Shows the typed VIDs in the table, and scrolls to it once they are there. */
  searchVids(text: string): void {
    if (this.isSearchingVids()) {
      return;
    }
    const { vids, skipped } = parseVids(text);
    this.skipped.set(skipped);
    this.ivaoLoginRequired.set(false);
    this.inputError.set('');
    if (vids.length === 0) {
      this.inputError.set('Enter at least one VID.');
      return;
    }
    if (vids.length > MAX_LOOKUP_VIDS) {
      this.inputError.set(`You entered ${vids.length} VIDs. Search up to ${MAX_LOOKUP_VIDS} at a time.`);
      return;
    }
    this.load({ vids, isVidSearch: true });
  }

  /** Back to everybody at the Philippine positions. */
  clearVids(field: HTMLTextAreaElement): void {
    field.value = '';
    this.skipped.set([]);
    this.inputError.set('');
    this.ivaoLoginRequired.set(false);
    this.load({ vids: [] });
  }

  /** Leaves for IVAO's log-in page and comes back to this page. */
  logInWithIvao(): void {
    this.auth.startIvaoLogin(null, '/atc-session-lookup').subscribe({
      error: (error: HttpErrorResponse) => this.error.set(this.errorMessage(error)),
    });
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

  /** Ascending, then descending, then back to the newest session first. */
  toggleSort(column: SessionColumn): void {
    this.pickedSort.set(nextSort(this.sort(), column));
    this.pager.goTo(0);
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
    this.load({ refresh: true });
  }

  private load({ refresh = false, vids = this.vids(), isVidSearch = false } = {}): void {
    // The answer for dates or VIDs chosen earlier must not arrive after this one.
    this.request?.unsubscribe();
    this.isLoading.set(true);
    this.isSearchingVids.set(isVidSearch);
    this.loadError.set('');
    const { from, to } = this.appliedDates();
    const dates = { ...(from ? { from_date: from } : {}), ...(to ? { to_date: to } : {}) };
    const headers = this.auth.getAdminApiHeaders();
    const answer =
      vids.length > 0
        ? this.http.post<AtcSessionsResponse>(ATC_LOOKUP_API, { vids, ...dates }, { headers })
        : this.http.get<AtcSessionsResponse>(`${ATC_LOOKUP_API}/sessions`, {
            headers,
            params: { ...dates, ...(refresh ? { refresh: true } : {}) },
          });
    this.request = answer.subscribe({
      next: (response) => {
        this.isLoading.set(false);
        this.isSearchingVids.set(false);
        this.vids.set(vids);
        this.list.set(response);
        this.pager.goTo(0);
        if (isVidSearch) {
          // Once the new rows are on the page.
          setTimeout(() => this.scrollToTable());
        }
      },
      error: (error: HttpErrorResponse) => {
        this.isLoading.set(false);
        this.isSearchingVids.set(false);
        if (vids.length > 0 && error.error?.code === 'IVAO_LOGIN_REQUIRED') {
          this.lookupOpen.set(true);
          this.ivaoLoginRequired.set(true);
          return;
        }
        const message = this.errorMessage(error);
        // The sessions already on the page stay; without any, the reason takes their place.
        (this.list() ? this.error : this.loadError).set(message);
      },
    });
  }

  private scrollToTable(): void {
    const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.panel()?.nativeElement.scrollIntoView({ behavior: isReduced ? 'auto' : 'smooth', block: 'start' });
  }

  async exportSessions(type: 'xlsx' | 'csv'): Promise<void> {
    const rows = toSessionExportRows(this.rows(), this.isSimplified(), this.isLookup());
    const fileName = `atc-session-lookup-demo-${this.files.getCurrentDateStamp()}.${type}`;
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

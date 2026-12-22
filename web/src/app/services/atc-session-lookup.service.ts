import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';

import { environment } from '../../environments/environment';
import {
  AtcLookupResult,
  AtcLookupTableRow,
  MAX_LOOKUP_VIDS,
  parseVids,
  toTableRow,
} from '../shared/atc-lookup-format';
import { buildSubmitErrorMessage } from '../shared/submit-error-utils';
import { AdminAuthService } from './admin-auth.service';

const ATC_LOOKUP_API = `${environment.apiUrl.replace(/\/$/, '')}/atc-lookup`;
const LOOKUP_UNAVAILABLE_MESSAGE = 'The IVAO lookup is not available right now. Please try again in a few moments.';

/**
 * The search of the ATC Session Lookup page. Provided by the page itself, so the results are gone once it is left (and
 * never seen by the next person to log in).
 */
@Injectable()
export class AtcSessionLookupService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AdminAuthService);

  readonly loading = signal(false);
  /** The search could not be done (shown in a popup). */
  readonly error = signal('');
  /** What was typed cannot be searched (shown under the field). */
  readonly inputError = signal('');
  /** What was typed that is not a VID. */
  readonly skipped = signal<readonly string[]>([]);
  readonly rows = signal<readonly AtcLookupTableRow[]>([]);

  search(text: string): void {
    if (this.loading()) {
      return;
    }
    const { vids, skipped } = parseVids(text);
    this.rows.set([]);
    this.error.set('');
    this.inputError.set('');
    this.skipped.set(skipped);

    if (vids.length === 0) {
      this.inputError.set('Enter at least one VID.');
      return;
    }
    if (vids.length > MAX_LOOKUP_VIDS) {
      this.inputError.set(`You entered ${vids.length} VIDs. Search up to ${MAX_LOOKUP_VIDS} at a time.`);
      return;
    }

    this.loading.set(true);
    this.http
      .post<{ rows: AtcLookupResult[] }>(ATC_LOOKUP_API, { vids }, { headers: this.auth.getAdminApiHeaders() })
      .subscribe({
        next: ({ rows }) => {
          this.rows.set(rows.map(toTableRow));
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.error.set(
            error.status === 503
              ? error.error?.message || LOOKUP_UNAVAILABLE_MESSAGE
              : buildSubmitErrorMessage(error, { fallbackMessage: LOOKUP_UNAVAILABLE_MESSAGE }),
          );
          this.loading.set(false);
        },
      });
  }
}

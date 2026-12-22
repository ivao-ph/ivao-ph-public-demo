import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';

import { PlaceholderBannerComponent } from '../../placeholders/banner/placeholder-banner';
import { AtcSessionLookupService } from '../../services/atc-session-lookup.service';
import { ATC_LOOKUP_HEADERS, MAX_LOOKUP_VIDS, toExportRows } from '../../shared/atc-lookup-format';
import { PopupMessageComponent } from '../../shared/popup/popup-message';
import { TemplateImportExportService } from '../../shared/template-import-export.service';

const EXPORT_FAILED_MESSAGE = 'The file could not be created. Please try again.';

@Component({
  selector: 'app-atc-session-lookup',
  standalone: true,
  imports: [CommonModule, PlaceholderBannerComponent, PopupMessageComponent],
  providers: [AtcSessionLookupService],
  templateUrl: './atc-session-lookup.html',
  styleUrl: './atc-session-lookup.css',
})
export class AtcSessionLookupComponent {
  private readonly title = inject(Title);
  private readonly files = inject(TemplateImportExportService);
  readonly lookup = inject(AtcSessionLookupService);

  readonly headers = ATC_LOOKUP_HEADERS;
  readonly maxVids = MAX_LOOKUP_VIDS;

  constructor() {
    this.title.setTitle('IVAO Philippines - ATC Session Lookup');
  }

  /** Enter searches; Shift+Enter is not caught here, so it still starts a new line. */
  onEnter(event: Event, text: string): void {
    event.preventDefault();
    this.lookup.search(text);
  }

  async exportExcel(): Promise<void> {
    try {
      await this.files.downloadXlsx(this.fileName('xlsx'), toExportRows(this.lookup.rows()));
    } catch {
      this.lookup.error.set(EXPORT_FAILED_MESSAGE);
    }
  }

  exportCsv(): void {
    // A spreadsheet would run a CSV value starting with = + - @ as a formula (an IVAO nickname is free text).
    const rows = toExportRows(this.lookup.rows()).map((row) =>
      row.map((cell) => (/^[=+\-@]./.test(cell) ? `'${cell}` : cell)),
    );
    this.files.downloadCsv(this.fileName('csv'), rows);
  }

  private fileName(extension: string): string {
    return `atc-session-lookup-demo-${this.files.getCurrentDateStamp()}.${extension}`;
  }
}

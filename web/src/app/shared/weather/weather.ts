import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';

import { Notam, WeatherService } from '../../services/weather.service';
import { decodeNotam } from './notam-decoder';

/**
 * The Weather or the NOTAMs tab of the lounges, for the airport chosen there. The state comes from the shared
 * WeatherService, so both lounges show the same.
 */
@Component({
  selector: 'app-weather',
  standalone: true,
  imports: [CommonModule, DatePipe],
  templateUrl: './weather.html',
  styles: `
    :host {
      display: block;
    }

    .weather-reload-row {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 0.5rem;
    }
  `,
})
export class WeatherComponent {
  private readonly weather = inject(WeatherService);

  readonly part = input.required<'weather' | 'notams'>();

  readonly weatherShownIcao = this.weather.shownIcao;
  readonly metarCard = this.weather.metarCard;
  readonly tafCard = this.weather.tafCard;
  readonly modelCard = this.weather.modelCard;
  readonly notamCard = this.weather.notamCard;
  readonly activeNotams = this.weather.activeNotams;
  readonly upcomingNotams = this.weather.upcomingNotams;
  readonly reportsLoading = this.weather.reportsLoading;
  readonly notamsLoading = this.weather.notamsLoading;
  readonly plainEnglish = this.weather.plainEnglish;
  readonly pasting = this.weather.pasting;
  readonly pasted = this.weather.pasted;

  /** Each listed NOTAM in plain words; worked out only while "Plain English" is on. */
  readonly decodedNotams = computed(
    () =>
      new Map(
        (this.notamCard().data?.notams ?? []).map((notam) => [notam, decodeNotam(notam.text, notam.qCode ?? '')]),
      ),
  );
  /** The pasted NOTAM in plain words; null while the box is empty. */
  readonly decodedPaste = computed(() => (this.pasted().trim() ? decodeNotam(this.pasted()) : null));
  /** The "Paste" button is offered only where the browser can read the clipboard. */
  readonly canReadClipboard = !!navigator.clipboard?.readText;
  readonly clipboardRefused = signal(false);

  reloadReports(): void {
    this.weather.reloadReports();
  }

  reloadNotams(): void {
    this.weather.reloadNotams();
  }

  setPlainEnglish(on: boolean): void {
    this.weather.setPlainEnglish(on);
  }

  togglePasting(): void {
    this.clipboardRefused.set(false);
    this.pasting.set(!this.pasting());
  }

  setPasted(text: string): void {
    this.clipboardRefused.set(false);
    this.pasted.set(text);
  }

  async pasteFromClipboard(): Promise<void> {
    try {
      this.setPasted(await navigator.clipboard.readText());
    } catch {
      this.clipboardRefused.set(true);
    }
  }

  /** How long a NOTAM applies: "5 h" up to 48 hours, then whole days ("14 days"). A 23:59 end counts as the full day. */
  formatNotamDuration(notam: Notam): string {
    if (!notam.to) {
      return '';
    }
    const hours = Math.round((Date.parse(notam.to) - Date.parse(notam.from)) / (60 * 60 * 1000));
    if (hours <= 48) {
      return `${Math.max(hours, 1)} h`;
    }
    const days = Math.round(hours / 24);
    return `${days} days`;
  }
}

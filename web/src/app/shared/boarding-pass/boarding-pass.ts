import { CommonModule, Location } from '@angular/common';
import { Component, HostBinding, inject, Input, OnDestroy, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';

import { code128 } from '../code128';
import { CutEffect, cutEffects } from './boarding-pass-cut';
import { cardTitles } from './boarding-pass-title';

/** How long after the cut the next page opens, so the strip is seen tearing off first. */
const TEAR_DELAY_MS = 250;

/**
 * The card of the sign-in pages, styled as a boarding pass: a header with a shuffled title, the page heading, the
 * projected form and a tear-off strip whose barcode leads to the Home page (by scanner, click or tap).
 */
@Component({
  selector: 'app-boarding-pass',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './boarding-pass.html',
  styleUrl: './boarding-pass.css',
  host: { '[attr.data-cut]': 'cut()' },
})
export class BoardingPassComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private tearTimer?: ReturnType<typeof setTimeout>;

  /** The page heading (the page's `h1`). */
  @Input({ required: true }) heading = '';
  /** The line under the heading; nothing is shown when empty. */
  @Input() subtitle = '';
  /**
   * Log In: its subtitle is one line while the other pages' are two, so its whole card starts one line lower and the
   * first field sits at the same height on all three pages.
   */
  @Input() @HostBinding('class.pass--one-line') oneLineSubtitle = false;
  /** Deal the next header title (the Log In page); without it the card keeps the title on show. */
  @Input() newTitle = false;
  /** While a log-in is being checked, the strip is no link; the page cuts it off itself with `tearOff`. */
  @Input() locked = false;

  cardTitle = '';
  /** The barcode of the public demo's address, so it is the same wherever the demo is opened. */
  readonly homeBarcode = code128('https://ivao-ph.github.io/ivao-ph-public-demo/');
  readonly homeHref = inject(Location).prepareExternalUrl('/home');
  /** How the strip was cut off the card; null while the card is whole. */
  readonly cut = signal<CutEffect | null>(null);

  ngOnInit(): void {
    this.cardTitle = this.newTitle ? cardTitles.next() : cardTitles.current();
  }

  ngOnDestroy(): void {
    // Leaving the page another way in the meantime must not be followed by a jump to Home.
    clearTimeout(this.tearTimer);
  }

  onStripClick(event: MouseEvent): void {
    if (this.locked) return;
    // A click that asks for a new tab, a new window or a download is left to the browser.
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    this.tearOff(() => void this.router.navigateByUrl('/home'));
  }

  /** Cuts the strip off in one of its ways, then opens the next page. With reduced motion, it opens at once. */
  tearOff(openNext: () => void): void {
    if (this.cut()) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      openNext();
      return;
    }
    this.cut.set(cutEffects.next());
    this.tearTimer = setTimeout(openNext, TEAR_DELAY_MS);
  }
}

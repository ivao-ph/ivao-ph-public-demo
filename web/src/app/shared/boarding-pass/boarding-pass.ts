import { CommonModule, Location } from '@angular/common';
import { Component, HostBinding, inject, Input, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';

import { code128 } from '../code128';
import { CutEffect, cutEffects } from './boarding-pass-cut';
import { cardTitles } from './boarding-pass-title';

/** How long after a click Home opens, so the strip is seen tearing off first. */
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

  cardTitle = '';
  /**
   * The barcode of the site's own address as this page was opened, so it is right in every environment. The bare
   * address leads to Home and keeps the barcode short, so its bars stay wide enough to scan.
   */
  readonly homeBarcode = code128(document.baseURI);
  readonly homeHref = inject(Location).prepareExternalUrl('/home');
  /** How the strip was cut off the card; null while the card is whole. */
  @HostBinding('attr.data-cut') cut: CutEffect | null = null;

  ngOnInit(): void {
    this.cardTitle = this.newTitle ? cardTitles.next() : cardTitles.current();
  }

  ngOnDestroy(): void {
    // Leaving the page another way in the meantime must not be followed by a jump to Home.
    clearTimeout(this.tearTimer);
  }

  /** Cuts the strip off in one of its ways, then opens Home. With reduced motion, Home opens at once. */
  tearOff(event: MouseEvent): void {
    // A click that asks for a new tab, a new window or a download is left to the browser.
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (this.cut) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      void this.router.navigateByUrl('/home');
      return;
    }
    this.cut = cutEffects.next();
    this.tearTimer = setTimeout(() => void this.router.navigateByUrl('/home'), TEAR_DELAY_MS);
  }
}

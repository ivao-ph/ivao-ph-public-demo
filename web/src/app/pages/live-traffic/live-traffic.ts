import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeResourceUrl, Title } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';

import { OnlineAtc, OnlinePilot, OnlineTrafficService } from '../../services/online-traffic.service';
import { WebeyeTarget, webeyeMapUrl, webeyeUrl } from '../../shared/webeye';

interface MapView {
  readonly url: SafeResourceUrl;
  /** What the map is centred on, or why it is not; empty for the plain map. */
  readonly note: string;
}

/**
 * The Live Traffic page: IVAO Webeye's map below the site header. The "Track" icons of the online lists open it with
 * ?callsign= (a pilot) or ?atcId= (a controller's IVAO session id); the map is then centred on the position in that list.
 */
@Component({
  selector: 'app-live-traffic',
  standalone: true,
  templateUrl: './live-traffic.html',
  styleUrl: './live-traffic.css',
  host: {
    '[style.--live-traffic-top.px]': 'top()',
    '(window:resize)': 'measureTop()',
  },
})
export class LiveTrafficComponent {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly traffic = inject(OnlineTrafficService);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });

  private readonly target = computed<WebeyeTarget>(() => ({
    callsign: this.params().get('callsign')?.trim().toUpperCase(),
    atcId: this.params().get('atcId'),
  }));

  readonly newTabUrl = computed(() => webeyeUrl(this.target()));

  /**
   * The map to show; null while the list with the position is loading. The lists are read untracked: their refresh every
   * minute must not load the map again under the visitor's hands.
   */
  readonly view = computed<MapView | null>(() => {
    const { callsign, atcId } = this.target();
    if (callsign) {
      return this.traffic.pilotsLoaded()
        ? this.viewOf(untracked(this.traffic.pilots).find((pilot) => pilot.callsign === callsign))
        : null;
    }
    if (atcId) {
      return this.traffic.atcLoaded()
        ? this.viewOf(
            untracked(this.traffic.atcGroups)
              .flatMap((group) => group.controllers)
              .find((atc) => String(atc.sessionId) === atcId),
          )
        : null;
    }
    return { url: this.trustedMap(null), note: '' };
  });

  /** Where the page starts, below the site header, whose height depends on the screen width. */
  readonly top = signal(0);

  constructor() {
    inject(Title).setTitle('IVAO Philippines - Live Traffic');
    inject(DestroyRef).onDestroy(this.traffic.acquire());
    afterNextRender(() => this.measureTop());
  }

  measureTop(): void {
    this.top.set(Math.round(this.host.nativeElement.getBoundingClientRect().top + window.scrollY));
  }

  private viewOf(online: OnlinePilot | OnlineAtc | undefined): MapView {
    if (!online) {
      return { url: this.trustedMap(null), note: 'No longer in the online lists' };
    }
    const { callsign, latitude, longitude } = online;
    return typeof latitude === 'number' && typeof longitude === 'number'
      ? { url: this.trustedMap({ latitude, longitude }), note: callsign }
      : { url: this.trustedMap(null), note: `${callsign} has no position` };
  }

  /** Safe to trust: webeyeMapUrl always gives an address on webeye.ivao.aero. */
  private trustedMap(position: Parameters<typeof webeyeMapUrl>[0]): SafeResourceUrl {
    return this.sanitizer.bypassSecurityTrustResourceUrl(webeyeMapUrl(position));
  }
}

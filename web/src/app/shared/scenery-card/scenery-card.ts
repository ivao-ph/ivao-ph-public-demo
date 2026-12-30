import { Component, computed, input } from '@angular/core';

import { environment } from '../../../environments/environment';
import { AuthImageDirective } from '../auth-image';
import { getLinkHost } from '../link-url';
import { SceneryImagePosition, sceneryImageStyle } from '../scenery-image';
import { SceneryLinks, sceneryDownloads } from '../scenery-simulators';

export const SCENERIES_API = `${environment.apiUrl.replace(/\/$/, '')}/sceneries`;

/** A scenery managed on Data Management > Sceneries, as the public API returns it (enabled ones only). */
export interface PublicScenery extends SceneryLinks, SceneryImagePosition {
  id: number;
  airport_icao: string;
  airport_name: string;
  note: string | null;
  has_image: boolean;
  /** The picture fills its 16:9 frame (what does not fit is cut off). */
  image_auto_fill: boolean;
  updated_at: string;
}

/** An empty picture: what shows (as the tinted box) while the real one loads. */
const BLANK_IMAGE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/**
 * The card of one scenery in a `ul.file-list`, on the FS Sceneries tab of the Pilot's Lounge:
 * `<li appSceneryCard [scenery]="scenery"></li>`. Each button opens the site the scenery is downloaded from.
 */
@Component({
  selector: 'li[appSceneryCard]',
  standalone: true,
  imports: [AuthImageDirective],
  host: { class: 'file-item' },
  template: `
    @if (imageUrl()) {
      <div class="scenery-image" [class.scenery-image--fill]="imageStyle()">
        <img
          [appAuthSrc]="imageUrl()"
          [appAuthFallback]="blankImage"
          [alt]="'Scenery of ' + scenery().airport_name"
          [style.object-position]="imageStyle()?.position"
          [style.transform-origin]="imageStyle()?.position"
          [style.transform]="imageStyle()?.transform"
        />
      </div>
    }
    <div class="file-item__text">
      <h2>{{ scenery().airport_icao }} - {{ scenery().airport_name }}</h2>
      @if (scenery().note) {
        <p>{{ scenery().note }}</p>
      }
      <ul class="scenery-links" [attr.aria-label]="'Downloads for ' + scenery().airport_icao">
        @for (download of downloads(); track download.label) {
          <li>
            <a
              class="scenery-link"
              [href]="download.url"
              target="_blank"
              rel="noopener noreferrer"
              [title]="download.url"
            >
              <strong>{{ download.label }}</strong>
              <span>{{ download.host }}</span>
            </a>
          </li>
        }
      </ul>
    </div>
  `,
  styleUrl: './scenery-card.css',
})
export class SceneryCardComponent {
  readonly scenery = input.required<PublicScenery>();

  readonly blankImage = BLANK_IMAGE;
  /** The picture's address ('' when the scenery has none). */
  readonly imageUrl = computed(() => {
    const { id, has_image, updated_at } = this.scenery();
    return has_image ? `${SCENERIES_API}/${id}/image?v=${encodeURIComponent(updated_at)}` : '';
  });
  /** How a picture that fills its frame is placed and zoomed (null when the whole picture is shown). */
  readonly imageStyle = computed(() => (this.scenery().image_auto_fill ? sceneryImageStyle(this.scenery()) : null));
  readonly downloads = computed(() =>
    sceneryDownloads(this.scenery()).map((download) => ({ ...download, host: getLinkHost(download.url) })),
  );
}

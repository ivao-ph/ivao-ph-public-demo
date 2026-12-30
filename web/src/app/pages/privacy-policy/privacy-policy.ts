import { Component, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';

import { PlaceholderBannerComponent } from '../../placeholders/banner/placeholder-banner';

/**
 * Privacy Policy page. The text below is a DRAFT outline of what this website actually does today; it has not been
 * reviewed by the division's staff or IVAO HQ and must be replaced with the approved policy before launch.
 */
@Component({
  selector: 'app-privacy-policy',
  standalone: true,
  imports: [PlaceholderBannerComponent],
  template: `
    <section class="home-shell">
      <div class="form-shell policy-page">
        <app-placeholder-banner title="Privacy Policy" subheading="IVAO PHILIPPINES"></app-placeholder-banner>

        <p class="policy-draft" role="note">
          Draft text. This policy is a placeholder until it is reviewed and approved by IVAO Philippines staff.
        </p>

        <h2>What we collect</h2>
        <ul>
          <li>
            <strong>Members list:</strong> the VID, name, country, division and, for staff, the role of members who are
            listed on the Members page.
          </li>
          <li>
            <strong>Staff accounts:</strong> the email address, name and VID of the people who manage this website, and
            the password (stored encrypted) of its administrator account.
          </li>
          <li>
            <strong>Logging in with IVAO:</strong> you log in on IVAO's own page, so this website never sees your IVAO
            password. IVAO tells us your VID, which we compare with our user accounts. The access that IVAO grants us is
            kept on our server, stored encrypted, is used for the ATC Session Lookup and to show you the names of online
            pilots and controllers, and ends when you log out or your session ends.
          </li>
          <li>
            <strong>Profile photos:</strong> the pictures a signed-in user uploads in Profile Settings. The head to
            chest picture of a listed staff member is shown on the Members and Contacts pages. The photo can be removed
            in Profile Settings at any time.
          </li>
          <li>
            <strong>Event history:</strong> the name of the staff user who added each event and of the one who last
            changed it, shown to the signed-in staff who manage or approve events.
          </li>
          <li>
            <strong>ATC Session Lookup:</strong> staff with access see the online sessions at the Philippine ATC
            positions from IVAO (position, times, and the name, VID, rating and division of the controller), can look up
            the ATC sessions of a VID at any position, with its IVAO join date and Members list date, and can save what
            they see as a file. None of this is stored by this website.
          </li>
          <li>
            <strong>ATC bookings:</strong> staff with access see the ATC bookings of the Philippines from the IVAO
            schedule (position, times, and the name, VID, rating and division of the controller) and can post the coming
            ones, with the name and VID, to an IVAO Philippines Discord channel. The bookings are not stored by this
            website.
          </li>
          <li>
            <strong>Your browser:</strong> your sign-in session, your Light / Dark / System theme choice, your Plain
            English choice for NOTAMs and the order of the greetings and cut effects on the sign-in card are kept in
            your browser's local storage. We do not use advertising cookies.
          </li>
        </ul>

        <h2>How we use it</h2>
        <p>
          We use this information only to run the IVAO Philippines website: to show the Members page, to let staff sign
          in and manage the site, and to remember your display preferences.
        </p>

        <h2>Sharing</h2>
        <p>We do not sell personal information. The Members page is public, so anyone can see what it lists.</p>
        <p>
          The Airport Parking map on the Pilot's Lounge and ATC Lounge pages and the airport map on the Airports page
          load their images from OpenStreetMap, so OpenStreetMap receives your IP address and browser details when a map
          is shown (see the
          <a href="https://osmfoundation.org/wiki/Privacy_Policy" target="_blank" rel="noopener noreferrer"
            >OpenStreetMap Foundation Privacy Policy</a
          >).
        </p>
        <p>
          The Live Traffic page shows IVAO Webeye, which is loaded from IVAO, so IVAO receives your IP address and
          browser details as if you had opened Webeye yourself.
        </p>

        <h2>Your choices</h2>
        <p>
          To change or remove your listing on the Members page, or to ask about the information we hold, contact an IVAO
          Philippines staff member.
        </p>
      </div>
    </section>
  `,
  styles: `
    .policy-page {
      font-family: 'IVAO Sans', inherit, sans-serif;
      color: var(--c-slate-800);
      line-height: 1.6;
    }

    .policy-page > :not(app-placeholder-banner) {
      max-width: 52rem;
    }

    h2 {
      margin: 1.75rem 0 0.5rem;
      color: var(--c-brand-ink);
      font-size: 1.35rem;
    }

    p,
    li {
      color: var(--c-slate-700);
    }

    .policy-draft {
      margin: 0 0 1rem;
      padding: 0.6rem 0.9rem;
      border: 1px solid var(--c-warning-line);
      border-radius: 8px;
      background: var(--c-warning-wash);
      color: var(--c-warning);
      font-weight: 600;
    }
  `,
})
export class PrivacyPolicyComponent {
  private readonly title = inject(Title);

  constructor() {
    this.title.setTitle('IVAO Philippines - Privacy Policy');
  }
}

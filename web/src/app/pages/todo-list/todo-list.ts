import { Component, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';

/** Hidden page of the public demo: nothing links to it, it is opened by typing /todo-list in the address. */
@Component({
  selector: 'app-todo-list',
  standalone: true,
  template: `
    <section class="home-shell">
      <div class="form-shell todo-page">
        <h2>New</h2>
        <ul>
          <li>Any IVAO member (valid VID) can submit an event suggestion, subject to events coordinator approval.</li>
          <li>
            Send notification to Discord if an ATC is online for the past 5 minutes. If the ATC came offline before 5
            minutes, do not send notification. If the same ATC goes offline then online then offline then online within 1
            hour, do not send notifications, but send another notification if the controller went offline before 1 hour
            and then goes online again after 1 hour. The 5 minutes and 1 minute can be configured in [config page].
          </li>
          <li>Online Controller to Discord notification</li>
        </ul>

        <h2>Home page</h2>
        <ul>
          <li>Updated banner image</li>
          <li>Add a Discord route link</li>
          <li>Video Montage (with Data Management page) - delay load (load after main page loaded)</li>
        </ul>

        <h2>Home page (with dependencies from other pages)</h2>
        <ul>
          <li>Spiel message: "We are open for ATC application / accept CATs &amp; Pilot trainings + Exam + practical tests"</li>
          <li>Spiel message: How to apply as ATC / rooster</li>
        </ul>

        <h2>Live Traffic tab</h2>
        <ul>
          <li>Opening another traffic track will close or update the opened tab</li>
          <li>Aircraft track for the past 24 hours using VID or Callsign</li>
        </ul>

        <h2>Pilot's Lounge Page</h2>
        <ul>
          <li>Add Pilot Booking for events / non-events</li>
          <li>Apply for ATC; Schedule submision for Exam/Training / accept CATs &amp; Pilot trainings + Exam + practical tests</li>
        </ul>

        <h2>ATC Lounge page</h2>
        <ul>
          <li>Add ATC Booking for events / non-events</li>
          <li>Schedule submision for Exam/Training</li>
          <li>
            Log book of current online status and number of hours online in the past - per ATC Controller &amp; last
            connected time &amp; hours (Admin view only?)
          </li>
        </ul>

        <h2>Members page (coordinate with IVAO team)</h2>
        <ul>
          <li>Fetch real ivao pilots from ivao that are registered in the Philippines</li>
        </ul>

        <h2>Join/Registration page</h2>
        <ul>
          <li>Join as Pilot</li>
          <li>Join as ATC</li>
          <li>Add also field of evidence if they are real ATC or pilot</li>
        </ul>

        <h2>Documents page (PROD)</h2>
        <ul>
          <li>
            Add
            <a href="https://www.caap.gov.ph/civil-aviation-regulations/" target="_blank" rel="noopener noreferrer"
              >https://www.caap.gov.ph/civil-aviation-regulations/</a
            >
          </li>
          <li>
            Add
            <a
              href="https://www.caap.gov.ph/civil-aviation-regulations-air-navigation-services/"
              target="_blank"
              rel="noopener noreferrer"
              >https://www.caap.gov.ph/civil-aviation-regulations-air-navigation-services/</a
            >
          </li>
        </ul>

        <h2>Charts page</h2>
        <ul>
          <li>
            Paid AIP here:
            <a
              href="https://www.ead.eurocontrol.int/fwf-eadbasic/public/cms/cmscontent.faces?configKey=default.home.page"
              target="_blank"
              rel="noopener noreferrer"
              >https://www.ead.eurocontrol.int/fwf-eadbasic/public/cms/cmscontent.faces?configKey=default.home.page</a
            >
          </li>
        </ul>

        <h2>Apply page</h2>
        <ul>
          <li>Get noreply email from ivao team for the sending</li>
        </ul>

        <h2>Exam page</h2>
        <ul>
          <li>Data Management page for this</li>
          <li>
            When failed, after 3 days by default or modified days + or manual approval of admin users to retake exam (set
            config for this + manual reset)
          </li>
          <li>Shuffle questions</li>
          <li>Total items: 30 items by default or modified (for Pilot, ATP, etc. Ask for category from sir AL)</li>
          <li>Time limit: 1 hour and 40 mins by default or modified</li>
        </ul>
      </div>
    </section>
  `,
  styles: `
    .todo-page {
      padding-top: 0.5rem;
      font-family: 'IVAO Sans', inherit, sans-serif;
      line-height: 1.6;
      overflow-wrap: anywhere;
    }

    h2 {
      margin: 1.75rem 0 0.5rem;
      color: var(--c-brand-ink);
      font-size: 1.35rem;
    }

    li {
      margin-bottom: 0.25rem;
      color: var(--c-slate-700);
    }
  `,
})
export class TodoListComponent {
  private readonly title = inject(Title);

  constructor() {
    this.title.setTitle('IVAO Philippines - TODO List');
  }
}

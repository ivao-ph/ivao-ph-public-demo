# IVAO Philippines - Public UI Demo

Front-end only preview of the IVAO Philippines website (Angular). The backend is not included or hosted, so pages that load data or log in will not work.

## View online

The site is published with GitHub Pages by the workflow in `.github/workflows/pages.yml` on every push to `main`.
In the repository, open Settings > Pages and set Source to "GitHub Actions". The address is `https://<github-user>.github.io/<repository-name>/`.

## Profile Settings

Open Log In and enter any VID: the demo signs you in as a dummy user (IVAO's log-in page is skipped, no backend is involved), and Profile Settings appears in the user menu. Changes are kept in your browser only.

## ATC Bookings

After Log In, open Data Management > ATC Bookings. A small Cloudflare Worker reads the Philippine bookings from IVAO and posts them to Discord, by button (once every 10 minutes for all visitors together) or every day at chosen times (up to 4, shared by all visitors). While that Worker is not connected, the page shows made-up bookings and cannot send.

## ATC Session Lookup

Open to everyone in the demo, without logging in. The same Cloudflare Worker reads the online sessions at the Philippine ATC positions, past and present, and the last ATC session of a VID from IVAO. The VID lookup has no names there; its sample VIDs (such as 100100, 100211 and 200447) show made-up details. While that Worker is not connected, the sessions are made up.

## Run locally

    cd web
    npm ci
    npm start

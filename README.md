# IVAO Philippines - Public UI Demo

Front-end only preview of the IVAO Philippines website (Angular). The backend is not included or hosted, so pages that load data or log in will not work.

## View online

The site is published with GitHub Pages by the workflow in `.github/workflows/pages.yml` on every push to `main`.
In the repository, open Settings > Pages and set Source to "GitHub Actions". The address is `https://<github-user>.github.io/<repository-name>/`.

## Profile Settings

The Log In page has two ways in. **Log in with IVAO** is the real log-in, on IVAO's own page; a small Cloudflare Worker keeps it (encrypted, for at most 12 hours) and this site never sees the password. **Try the Demo** signs you in as a made-up user, without an IVAO account. Both have Profile Settings in the user menu; changes there are kept in your browser only.

## ATC Bookings

After Log In, open Data Management > ATC Bookings. The Worker reads the Philippine bookings from IVAO and posts them to Discord, for authorized VIDs that are logged in with IVAO, by button (once every 10 minutes for all visitors together) or every day at chosen times (up to 4, shared by all visitors). While that Worker is not connected, the page shows made-up bookings and cannot send.

## ATC Session Lookup

Only for visitors who are logged in with IVAO. The Worker reads the online sessions at the Philippine ATC positions, past and present, and the last ATC session of a VID from IVAO, in the name of who is logged in: IVAO decides which names that person sees. While that Worker is not connected, the sessions are made up.

## Run locally

    cd web
    npm ci
    npm start

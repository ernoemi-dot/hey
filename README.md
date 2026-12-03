# Noemi psychotherapy practice website

Static HTML/CSS/JavaScript website deployed on Vercel. No frontend framework or build process is needed. The site currently includes German, English and Hungarian translations, and a disabled-by-default appointment booking integration.

## Languages

`translations.js` contains the dictionaries; `i18n.js` handles switching, browser language detection, persistent selection using localStorage, and language propagation to linked pages. German is the source language. Add new visible copy with `data-i18n="translation.key"`, and add keys to all three dictionaries. Use `data-i18n-aria` for accessibility labels. The legal pages must be reviewed by qualified German counsel before publication. Test the home page and both legal pages with `?lang=de`, `?lang=en`, and `?lang=hu`.

## Booking integration (not yet enabled)

The website includes `booking.js`, `api/availability.js`, `api/book.js`, and `lib/booking.js`. Calendar credentials stay on the server. Nothing is booked while `BOOKING_ENABLED` is absent or not `true`. Visitors see a translated not-yet-available message instead.

For Vercel production environment variables, configure:

| Variable | Meaning |
| --- | --- |
| `BOOKING_ENABLED` | `true` only after all testing and privacy review |
| `GOOGLE_CLIENT_ID` | OAuth 2.0 client ID of Noemi's Google project |
| `GOOGLE_CLIENT_SECRET` | Corresponding OAuth client secret |
| `GOOGLE_REFRESH_TOKEN` | Offline refresh token for the account that owns/writes the calendar; obtain with appropriate Google Calendar scopes |
| `GOOGLE_CALENDAR_ID` | Dedicated booking calendar ID; account must have write access and Meet creation rights |
| `BOOKING_SCHEDULE_JSON` | JSON mapping 0=Sunday through 6=Saturday to blocks of local Berlin time |
| `BOOKING_DURATION_MINUTES` | Integer between 15 and 180; e.g. `50` |
| `BOOKING_MIN_NOTICE_HOURS` | Nonnegative integer; e.g. `24` |
| `BOOKING_MAX_DAYS_AHEAD` | Integer from 1 to 365; e.g. `30` |

Example **illustrative only; do not activate without Noemi's approval**:
```json
{"2":[{"start":"10:00","end":"13:00"}],"3":[{"start":"10:00","end":"13:00"}],"4":[{"start":"10:00","end":"13:00"}]}
```
The server generates consecutive sessions of the configured length inside each time block, checks Google Calendar FreeBusy, rechecks immediately before inserting the event, and creates a unique Google Meet conference request and attendee invitation using `sendUpdates=all`. All times are displayed in `Europe/Berlin`; appointment availability is checked in that timezone. A deterministic event ID reduces duplicate booking collisions. It is not a substitute for rigorous concurrency and load testing.

**Google setup:** create/choose a Google Cloud project, enable the Google Calendar API, configure its OAuth consent screen and OAuth client, authorize the booking account with the appropriate Calendar permissions and offline access, and store the refresh token in Vercel server-side environment variables (never in GitHub or browser JS). Calendar-created Meet conferences may initially show a pending status; verify invitation emails and Meet links end to end using test accounts. The OAuth flow/token setup is not handled through the public website.

**Privacy:** only name, email and optional phone are requested; no symptom or diagnosis fields. Calendar event metadata uses a generic private appointment title and includes the attendee's name and email. Google Calendar and Meet are external processors/services; verify contractual/privacy requirements, third-country processing and retention, and document them in the privacy policy before enabling booking. Apply edge/server abuse controls, monitoring, retention policy, and a tested cancellation/rescheduling procedure. Prefer a separate practice calendar and identity.

## Launch checklist

- Confirm Noemi's exact professional title, approbation status, professional registration, credentials and legally permitted marketing statements before launch; the draft currently includes a claim to be an approbated psychological psychotherapist.
- Replace `[Nachname]`, practice postal address, `praxis@ihre-domain.de`, phone placeholders, biography, licence and chamber data.
- Have the Impressum, privacy policy and booking consent language reviewed and finalized for Vercel, Google Calendar/Meet, and any fonts/cookies.
- Consider serving fonts locally instead of fetching Google Fonts from a third party.
- Confirm whether bookings are online only or also in-person, initial consultations vs ongoing sessions, prices, cancellation rules, days/hours, lead time and booking horizon.
- Add a professional portrait and verify responsive layout, form states, screen-reader support, email invitations, Google Meet links, time-zone changes and concurrency before enabling `BOOKING_ENABLED`.
- Merge the feature branch only after review. Deployment through Vercel depends on the repository's deployment settings.

## Vercel

Import the repository; Framework Preset: Other. No build command required. The `api/` directory contains Vercel Node.js functions (CommonJS); runtime must support global `fetch` (Node.js 18+). Do not expose server-only environment variables through public Vercel prefixes.

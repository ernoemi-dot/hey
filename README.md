# Noemi's psychotherapy practice website

Static HTML/CSS/JavaScript deployed on Vercel. No frontend framework or build step is required.

## Languages

The homepage, legal pages, navigation, booking form and application messages support German, English and Hungarian. `translations.js` contains the copy; `i18n.js` provides the persistent language switcher and `?lang=de|en|hu` support. German is the source language. When modifying page content, update the corresponding dictionary entries and use `data-i18n` for newly added text.

## Booking and Google Meet

The website contains a responsive appointment picker for regular 50-minute therapy sessions only (no initial consultations); the public booking form is open to any visitor, without existing-patient authentication. **Live booking is disabled by default** and the visitor sees a clear setup notice until all configuration below is supplied.

Vercel Serverless Functions:
- `GET /api/availability` (no date) returns `dates`, the upcoming Berlin dates that have scheduled slots; the form only offers these dates
- `GET /api/availability?date=YYYY-MM-DD` returns available start/end times for that Berlin-local date
- `POST /api/book` accepts JSON `{name,email,start,consent:true}`, rechecks availability, creates a private Google Calendar event, requests a Google Meet conference and emails the attendee via Google Calendar invitations
- The prominent Book a Session button in the header navigates to the booking section on desktop and in the mobile menu. Open access does not imply a therapeutic relationship is automatically established; confirm acceptance, screening and service terms with Noemi before launch. A deterministic calendar event ID makes competing requests for the exact same start time conflict instead of creating duplicates. Calendar free/busy is checked before insert, but additional edge-level abuse/rate-limit protections should be configured before opening publicly.

Add the following **server-side environment variables in the Vercel project settings**, not in this repository:

| Variable | Description |
| --- | --- |
| `BOOKING_ENABLED` | Must equal `true` to enable booking |
| `GOOGLE_CLIENT_ID` | OAuth 2.0 web application's client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth client secret |
| `GOOGLE_REFRESH_TOKEN` | Refresh token issued by the calendar owner's consent |
| `GOOGLE_CALENDAR_ID` | Dedicated practice calendar where new appointments are created |
| `GOOGLE_PERSONAL_CALENDAR_ID` | Personal calendar to check for conflicts (free/busy only) |
| `BOOKING_DURATION_MINUTES` | Must be `50` (confirmed) |
| `BOOKING_MIN_NOTICE_HOURS` | Whole number ≥0 (Noemi must confirm) |
| `BOOKING_MAX_DAYS_AHEAD` | Whole number 1–365 (Noemi must confirm) |
| `BOOKING_SLOT_INTERVAL_MINUTES` | Optional. Minutes between slot starts (session + break), 50–240. Default `60`, so sessions start on the hour |
| `BOOKING_SCHEDULE_JSON` | JSON mapping weekday numbers (0=Sunday ... 6=Saturday) to arrays of time ranges in `Europe/Berlin`; Noemi must confirm actual availability |

Example **format only**, not a suggested clinical schedule:

```json
{"2":[{"start":"09:00","end":"12:00"}],"4":[{"start":"13:00","end":"17:00"}]}
```

Create a Google Cloud project, enable the Google Calendar API, configure an OAuth consent screen and obtain the calendar owner's explicit authorization with the correct Calendar event/freebusy scope. For reliable Google Meet generation, use the authorized Google Workspace/Calendar account that supports Meet conferencing. Do not put credentials in the client-side JavaScript, GitHub, or this README. End-to-end testing against the intended Google account is required before enabling live appointments.

Google Calendar availability checks both the dedicated practice calendar and Noemi's personal calendar. Personal calendar entries are used only as busy blocks; their titles and descriptions are never shown to visitors. A failed free/busy check for either calendar disables availability rather than exposing potentially occupied times. Appointments are created only in the practice calendar. Time slots use Berlin local time and account for seasonal clock changes.

## Launch checklist

1. Confirm Noemi's legal professional title and licence status. Replace all placeholder names, contact details, postal address and phone number before publication; do not claim Approbation before it is granted.
2. Complete and legally review Impressum and Datenschutzerklärung, including hosting, Google Calendar/Meet processing, any third-country transfers and data processing agreements. Confirm that the chosen Meet setup is appropriate for confidential therapeutic sessions.
3. Replace placeholder image and sample contact address.
4. Review the German, English and Hungarian content with a human, particularly legal and clinical terminology.
5. Consider self-hosting Google Fonts and updating the privacy notice accordingly.
6. Configure a consented Google OAuth connection and validated booking rules, plus rate limiting/anti-spam protections.
7. Perform tests: switch language on every page, navigate between pages, check mobile layout, booking form validation, daylight-saving times, overlapping appointments, simultaneous submissions, Google Meet link generation, and attendee emails.
8. Keep `BOOKING_ENABLED` unset or `false` until these checks pass.

## Deployment

Import this repository into Vercel and select Framework Preset **Other**. The static pages require no build command; the `api/` directory is served as Vercel serverless functions. Review the feature branch/pull request before merging into `main`.

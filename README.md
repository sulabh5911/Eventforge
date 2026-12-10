# EventForge

EventForge helps an organization create a free event, publish a small landing page, collect registrations, and manage its guest list.

## Stack

- **React and Vite** for the responsive organizer and public event interfaces.
- **Express** for the JSON API, authentication, validation, and server-enforced organization access.
- **SQLite with better-sqlite3** for a small, durable relational database that is easy to run locally without a separate database service.
- **HttpOnly session cookies** with signed JWTs and **bcryptjs** password hashing.

## Run locally

Requires Node.js 20 or newer.

1. Copy `.env.example` to `.env`. Set `JWT_SECRET` to a long, random value before deployment.
2. Install dependencies: `npm install`
3. Create the demo organization and sample event: `npm run seed`
4. Start the frontend and API: `npm run dev`
5. Open <http://localhost:5173>.

For a production-style local run, build the frontend with `npm run build`, set `NODE_ENV=production`, `PORT=3000`, and `COOKIE_SECURE=false` in `.env`, then run `npm start`. The local override is needed because localhost is plain HTTP; keep secure cookies enabled behind HTTPS in deployment. The Express server serves both the API and built frontend.

### Demo account

- Email: `hello@northstar.events`
- Password: `EventForge2026!`

The seed command is safe to run again. It creates the sample event only when it is missing. Change the demo password before using the demo database for anything beyond local evaluation.

## What works

- Organization sign-up, login, logout, hashed passwords, and an HttpOnly session cookie.
- Organizer dashboard with event totals, upcoming and past events, and recent registrations.
- Event editor covering required event details, organizer contact, page content, section visibility/order, accent color, and a full landing-page preview.
- Event name, description, date, start/end time, organizer name, and contact email are required; registration defaults to closing one day before the event.
- Custom registration fields with required/optional settings, common presets (name, email, phone, college, course, study year, company, designation, age, gender, and address), and short text, long text, email, phone, number, dropdown, radio, checkbox, and date types.
- Free ticket categories, per-category quantities, event capacity, optional registration start dates, and a default registration close date.
- Publish, close, and unpublish events; readable public event URLs.
- Public landing pages, server-validated registration, unique registration IDs, seat counts, and a registration confirmation screen.
- Confirmation emails through SMTP when configured. The registration still succeeds if SMTP is not configured or a mail send fails; the confirmation page explains the email status.
- Authenticated event banner and logo uploads (5 MB image limit) alongside public image URLs.
- Per-event guest list with full submitted details, search, ticket-category and registration-date filters, seat counts, and CSV export.
- Event deletion and publish/unpublish/close controls.
- Server-side checks scope event and registration management to the signed-in organization.

## Not included in this MVP

- Ticket QR codes, drag-and-drop section ordering, additional page templates, platform-admin tools, and a hosted deployment.
- Uploads are stored on local disk by default. Configure a persistent disk or cloud object storage before deploying to an environment with ephemeral filesystems.
- Page sections support custom headings and details, but do not yet provide rich text, speaker/sponsor profile cards, or fully customizable schedule and FAQ entries.
- Organizations may choose a new password at sign-up, but password recovery and account settings are not implemented.

## Data model

```text
organizations
  id (PK), name, email (unique), phone, password_hash, description, logo_url
       |
       +-- events
             id (PK), organization_id (FK), name, slug (unique), event details,
             status, page_json, form_json, tickets_json, registration dates,
             capacity
                   |
                   +-- registrations
                         id (PK), event_id (FK), ticket_id, code (unique),
                         participant_json, created_at
```

Event page sections, form definitions, and ticket categories are JSON columns on their owning event. This keeps the MVP's event configuration easy to evolve while registration submissions remain linked to the event and selected ticket. Ownership is checked in API queries, not inferred from client-provided organization IDs. SQLite enables foreign keys and indexes organization, event-slug, and event-registration lookups.

## Assumptions

- Registrations are always free; ticket categories describe audience/access types and seat limits, not prices.
- Registration closes one day before the event by default and cannot be set later than that; organizers may close earlier. Registration opening is optional.
- A ticket category's quantity cannot exceed the event's total capacity. Capacity is enforced again inside a database transaction when a participant registers.
- Draft events are private. Published events appear at their public URL; closed events remain visible but do not accept registrations.
- Confirmation is shown in the browser. Confirmation email is sent when SMTP is configured; registration still succeeds if delivery is unavailable.
- Demo data is created only when `npm run seed` is run.

## Environment

See `.env.example` for the supported settings. Do not commit `.env` or production credentials.

To send registration confirmations, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`. Port 465 normally uses `SMTP_SECURE=true`; port 587 normally uses `SMTP_SECURE=false`. Leave the SMTP settings empty to run without email delivery. Use an app password or provider-issued SMTP credentials, not an account's primary password.

`UPLOAD_DIR` defaults to `./uploads`. Uploaded banner and logo files are served from `/uploads`; ensure this directory is persistent and writable in deployment.

# Green Light Virtual Classroom Demo Backend

Demo version for portfolio showcase. No real student data.

Express backend for shared PostgreSQL records and Google Cloud Translation.
Gmail API sending is simulated by default in this public demo unless
`DEMO_EMAIL_SEND_ENABLED=true` is set with valid OAuth2 credentials.

## Setup

1. Copy `.env.example` to `.env` and set `GOOGLE_TRANSLATION_API_KEY`.
   `DATABASE_URL` is optional while the app is running in local data mode.
   Set `APP_URL` to the public frontend origin; reminder links are generated as
   `${APP_URL}/class/:classId` and never expose the saved JaaS meeting URL.
2. Install dependencies and start the backend:

```bash
npm install
npm run dev
```

Run `npm run db:setup` only after PostgreSQL has been provisioned.
Run it again when deploying recurring scheduling so the non-destructive
`ADD COLUMN IF NOT EXISTS` migrations add class-series metadata and its index.

Set `DATABASE_SSL=true` when the PostgreSQL provider requires TLS.

The frontend uses `http://localhost:5000` by default. Set `VITE_API_URL` in the
frontend environment when the backend is deployed elsewhere.

## Data endpoints

- `GET`, `POST /students`
- `PUT`, `DELETE /students/:id`
- `GET`, `POST /classes`
- `PUT`, `DELETE /classes/:id`
- `GET`, `POST /assignments`
- `DELETE /assignments/:id`
- `GET /attendance`
- `POST /attendance/check-in`
- `PUT /attendance/:assignmentId`

Deleting a student or class also deletes its assignments through PostgreSQL
foreign-key cascades.

## Gmail API test endpoint

The Gmail integration runs only in the backend. OAuth client secrets and refresh
tokens must never be added to React or any `VITE_*` environment variable.

1. Enable Gmail API in a Google Cloud project.
2. Configure the OAuth consent screen and create an OAuth client.
3. Authorize the account with the
   `https://www.googleapis.com/auth/gmail.send` scope and obtain a refresh token.
4. Copy `.env.example` to `.env` and set `GMAIL_CLIENT_ID`,
   `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, and `GMAIL_SENDER_EMAIL`.
5. Restart the backend and call `POST /api/email/test-send`:

```json
{
  "to": "demo.student@example.com",
  "subject": "Green Light Drivers Test Email",
  "body": "This is a test email from the Green Light Drivers platform."
}
```

The OAuth account must be permitted to send as `GMAIL_SENDER_EMAIL`. This route
is intentionally not connected to the frontend Email Center yet.

### Generate a Gmail refresh token

Add `GMAIL_CLIENT_ID` and `GMAIL_CLIENT_SECRET` to `backend/.env`. In the Google
Cloud OAuth client, allow the same redirect URI configured as
`GMAIL_OAUTH_REDIRECT_URI` (the default is
`http://localhost:3000/oauth2callback`). Then run from the backend directory:

```bash
npm run gmail:token
```

1. Open the authorization URL printed in the terminal.
2. Approve the `https://www.googleapis.com/auth/gmail.send` permission.
3. After Google redirects, copy either the `code` query parameter or the full
   redirected URL. The local page does not need to load successfully.
4. Paste it at the terminal prompt.
5. Copy the printed refresh token into `backend/.env` as
   `GMAIL_REFRESH_TOKEN`.

The helper reads secrets from `.env`, prints the refresh token once, and never
writes credentials or tokens to source files. `backend/.env` is git-ignored.

## Scheduled class emails

The backend checks scheduled class reminder and starting-soon emails every 15
seconds in development and every 60 seconds when `NODE_ENV=production`.
Local-mode schedules are persisted in `backend/data/emailSchedules.json`
and survive backend restarts. Email Center synchronizes status changes from this
store, including Sent timestamps and Failed error messages.

Scheduled and manual class emails always rebuild their join URL from `APP_URL`
and the class ID at send time. Saved `meetingLink` values remain internal to the
embedded classroom.

Use the one-minute reminder and starting-soon test buttons in Email Center for a
quick end-to-end Gmail test. Scheduler state and the next due email are visible in
the Email Scheduler Debug section.

Run the isolated scheduler test without sending real Gmail messages:

```bash
npm run test:scheduler
```

## Translation endpoint

`POST /api/translate`

```json
{
  "text": "Today we will discuss safe driving.",
  "targetLanguage": "Spanish"
}
```

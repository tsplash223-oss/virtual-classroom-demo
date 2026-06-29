# Green Light Virtual Classroom Demo

Demo version for portfolio showcase. No real student data.

Green Light Virtual Classroom Demo is a sanitized public portfolio build of a role-based virtual classroom platform. It keeps the core admin, instructor, student, attendance, certificate, translation/caption, email automation, PostgreSQL, and Jitsi/JaaS integration structure while replacing production data and credentials with fake sample records.

## Tech Stack

- React and Vite frontend
- Express backend
- PostgreSQL support with local fallback data
- Google Cloud Translation API integration structure
- Gmail OAuth2 automation structure
- Jitsi/JaaS video classroom integration structure

## Features

- Admin dashboard DEMO
- Instructor dashboard DEMO
- Student portal DEMO
- Class and recurring class creation
- Student assignment and attendance tracking
- Certificate workflow UI
- Embedded video classroom UI
- Translation and live caption UI
- Gmail automation UI, scheduler, previews, and activity logs
- Role-based login

## Demo Credentials

Admin:

- User ID: `demo-admin`
- Password: `demo123`

Instructor:

- User ID: `demo-instructor`
- Password: `demo123`

Student:

- User ID: `demo-student`
- Password: `demo123`

## Setup

Install dependencies:

```bash
npm install
npm --prefix backend install
npm --prefix frontend install
```

Copy the example environment files if you want local backend services:

```bash
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
```

Run the app:

```bash
npm run dev
```

Build the frontend:

```bash
npm run build
```

## Environment Variables

Backend placeholders:

```env
GOOGLE_TRANSLATION_API_KEY=your_google_translation_api_key
GMAIL_CLIENT_ID=your_gmail_client_id
GMAIL_CLIENT_SECRET=your_gmail_client_secret
GMAIL_REFRESH_TOKEN=your_gmail_refresh_token
DATABASE_URL=your_database_url
JAAS_APP_ID=your_jaas_app_id
JAAS_KEY_ID=your_jaas_key_id
JAAS_PRIVATE_KEY=your_jaas_private_key
DEMO_EMAIL_SEND_ENABLED=false
```

Frontend placeholders:

```env
VITE_API_URL=http://localhost:5000
VITE_APP_URL=http://localhost:5173
VITE_JAAS_APP_ID=your_jaas_app_id
```

By default, demo email sending is simulated. Real Gmail messages are not sent unless `DEMO_EMAIL_SEND_ENABLED=true` and valid Gmail OAuth credentials are configured.

## Safety Note

This is a sanitized demo version and does not include production credentials, real student data, or private business records.

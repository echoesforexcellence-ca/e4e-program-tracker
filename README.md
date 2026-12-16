# E4E Program Tracker

Tracks E4E cohort programs (7 or 8 sessions) and one-day girls' and boys' workshops:

- Program details: type, name, location, start and end dates, E4E lead
- Participants (first name + last initial only, for privacy) with registration status
- Per session: date, facilitators, youth mentors, guest speaker and topic, notes
- Cohort roles per session: Chair, Timer, Table Topics Leader, General Evaluator, Jokester
- Attendance per session: Present, Absent or Excused (with a "please specify" note); workshops have one check for the day
- Exports: Excel workbook per program or for all programs, roster and attendance CSV, printable summary

Data is stored in **Netlify Database** (Postgres) and the app is protected by **Netlify Identity** (invite only).

## Setting up on Netlify

1. In Netlify, choose **Add new project → Import an existing project → GitHub**, pick this repository and click **Deploy**. Build settings come from `netlify.toml`, and the database is created and set up automatically on the first deploy.
2. Open **Project configuration → Identity** and click **Enable Identity**.
3. Under **Identity → Registration**, set registration to **Invite only**.
4. Open the **Identity** tab, click **Invite users** and enter each team member's email. They get an email, click the link, and choose a password.

## Local development

```bash
npm install
npx netlify-cli database migrations apply   # set up the local database
ALLOW_DEV_AUTH=1 VITE_DEV_NO_AUTH=1 npx vite  # skip login on localhost only
npm test                                      # API tests against a throwaway local database
```

## Project layout

- `netlify/database/migrations/` – database schema (applied automatically on deploy; never edit an applied migration, add a new one)
- `netlify/functions/api.ts` – the `/api/*` endpoint (login check + routing)
- `netlify/lib/api.ts` – API logic
- `shared/` – data types and attendance math shared by the app and the API
- `src/` – the React app

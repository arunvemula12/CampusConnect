# CampusConnect API

Flask API for the CampusConnect event and registration system.

## Local setup

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python app.py
```

Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in `backend/.env`. The backend
accepts `SUPABASE_SERVICE_ROLE_KEY` as an alternative name. Keep this key only
on the backend; the publishable key cannot create or edit events in the
deployed database.

The API runs at `http://127.0.0.1:5000`.

`GET /` checks the Supabase `users` table and returns only whether the database
is reachable. It never returns credentials or user records.

## Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/events` | List events |
| POST | `/api/events` | Create an event |
| GET | `/api/events/<event_id>` | Get event details |
| PATCH | `/api/events/<event_id>` | Update an event or status |
| DELETE | `/api/events/<event_id>` | Delete an event and its registrations |
| POST | `/api/registrations` | Create a registration |
| DELETE | `/api/registrations/<registration_id>?user_id=<user_id>` | Cancel a registration |
| GET | `/api/me/registrations?user_id=<user_id>` | List one user's registrations |
| GET | `/api/events/<event_id>/registrations` | List registrations for an event |

Create a registration with:

```json
{
  "user_id": "USER_ID",
  "event_id": "EVENT_ID"
}
```

The API allows cross-origin requests. It has no authentication or authorization.

## Frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

In local development the frontend defaults to `http://127.0.0.1:5000/api`.
For deployment set `VITE_API_URL` to the HTTPS Flask API base ending in `/api`.
Vite embeds `VITE_` variables in the browser bundle at build time, so set it in
Vercel and redeploy whenever the URL changes. The frontend has no sign-in flow; use an
existing user ID with **Use profile** and switch between Student and Organizer.
Event rows are scoped to `events.organizer_id` for the selected organizer.
The organizer editor uses the Stitch event fields `name`, `category`,
`description`, `date`, `deadline`, `startTime`, `endTime`, `location`,
`capacity`, and `banner`, with `organizer_id` and `status` for ownership and
registration state.

### Atomic registration setup

Event creation, editing, and registration capacity checks require the event
columns, PostgreSQL function, and unique index in
`backend/migrations/20261231_register_for_event.sql`. Apply this migration in
the Supabase SQL Editor before using those features. It extends the existing
`events(id, title, capacity, status, organizer_id)` and
`registrations(id, event_id, user_id)` tables. Registration lists refresh every
15 seconds and when the window gets focus.

## Vercel deployment

The Vite app is in `frontend`. Import the repository into Vercel and set:

| Setting | Value |
|---|---|
| Root Directory | `frontend` |
| Framework Preset | `Vite` |
| Install Command | `npm install` |
| Build Command | `npm run build` |
| Output Directory | `dist` |

`frontend/vercel.json` contains the same build settings and an SPA fallback for
client-side paths. Add this Vercel environment variable for Production and
Preview, replacing the hostname with the exact Render service URL:

```text
VITE_API_URL=https://campusconnect-4yu5.onrender.com/api
```

The Flask API uses Flask-CORS with wildcard origins and does not enable cookie
credentials, matching the current no-auth MVP. Keep Supabase values only on
Render; never add them to `VITE_` variables.

## Render deployment

This repository includes `render.yaml`. In Render:

1. Create a Blueprint or Web Service.
2. Set the repository root to `CampusConnect`.
3. Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` as environment variables. Keep
   the secret key on Render; do not add it to Vercel or any `VITE_` variable.
4. Use `backend` as the root directory.
5. Use `pip install -r requirements.txt` as the build command.
6. Use `gunicorn app:app` as the start command.

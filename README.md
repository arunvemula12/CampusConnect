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

Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `backend/.env`.

The API runs at `http://127.0.0.1:5000`.

## Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/events` | List events |
| GET | `/api/events/<event_id>` | Get event details |
| POST | `/api/registrations` | Create a registration |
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

## Render deployment

This repository includes `render.yaml`. In Render:

1. Create a Blueprint or Web Service.
2. Set the repository root to `CampusConnect`.
3. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` as environment variables.
4. Use `backend` as the root directory.
5. Use `pip install -r requirements.txt` as the build command.
6. Use `gunicorn app:app` as the start command.

import os
from flask import Flask, jsonify, request
from flask_cors import CORS
from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
CORS(app)

supabase_key = (
    os.environ.get("SUPABASE_SECRET_KEY")
    or os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    or os.environ["SUPABASE_PUBLISHABLE_KEY"]
)
supabase: Client = create_client(os.environ["SUPABASE_URL"], supabase_key)


def api_error_response(error):
    message = str(error)
    if 'permission denied for table' in message.lower() or '42501' in message:
        return jsonify({"error": "Supabase is blocking this write. Add SUPABASE_SECRET_KEY to the Render environment, then redeploy the API."}), 503
    return jsonify({"error": message}), 500

EVENT_FIELDS = {
    'title': ('name', 'title'),
    'category': ('category',),
    'description': ('description',),
    'event_date': ('date', 'event_date'),
    'deadline': ('deadline', 'registration_deadline'),
    'start_time': ('startTime', 'start_time'),
    'end_time': ('endTime', 'end_time'),
    'location': ('location',),
    'capacity': ('capacity',),
    'banner_url': ('banner', 'banner_url'),
    'organizer_id': ('organizer_id',),
    'status': ('status',),
}


def event_table_columns():
    rows = supabase.table('events').select('*').limit(1).execute().data or []
    if rows:
        return set(rows[0].keys())
    # The deployed table can be empty. Its known base schema uses these fields.
    return {'id', 'title', 'organizer_id', 'capacity', 'status'}


def normalize_event_fields(data, columns):
    normalized = {}
    omitted = []
    for column, aliases in EVENT_FIELDS.items():
        present = next((key for key in aliases if key in data), None)
        if present is None:
            continue
        if column in columns:
            normalized[column] = data[present]
        elif present not in ('organizer_id', 'status'):
            omitted.append(present)
    return normalized, omitted


@app.route('/')
def index():
    try:
        supabase.table('users').select('id').limit(1).execute()
        return jsonify({"status": "ok", "database": "connected"}), 200
    except Exception:
        # Keep credentials and database internals out of the public health response.
        return jsonify({"status": "error", "database": "unavailable"}), 503


@app.route('/api/events', methods=['GET', 'POST', 'OPTIONS'])
def get_events():
    if request.method == 'OPTIONS':
        return '', 204

    if request.method == 'POST':
        data = request.get_json(silent=True) or {}
        if not data.get('organizer_id') or not (data.get('name') or data.get('title')):
            return jsonify({"error": "organizer_id and name are required"}), 400
        try:
            columns = event_table_columns()
        except Exception as error:
            return jsonify({"error": f"Could not inspect the events table: {error}"}), 503
        data, omitted_fields = normalize_event_fields(data, columns)
        if data.get('capacity') is not None:
            try:
                capacity = int(data['capacity'])
                if capacity < 1 or str(capacity) != str(data['capacity']).strip():
                    raise ValueError
                data['capacity'] = capacity
            except (TypeError, ValueError):
                return jsonify({"error": "capacity must be a whole number greater than zero"}), 400
        if data.get('deadline') and data.get('date') and data['deadline'] > data['date']:
            return jsonify({"error": "Registration deadline must be on or before the event date"}), 400
        try:
            data.setdefault('status', 'open')
            response = supabase.table('events').insert(data).execute()
            event = response.data[0]
            if omitted_fields:
                event['_warnings'] = ['Some event details could not be saved because the database is missing fields: ' + ', '.join(omitted_fields) + '. Apply the event schema migration in backend/migrations/20261231_register_for_event.sql.']
            return jsonify(event), 201
        except Exception as error:
            return api_error_response(error)

    try:
        response = supabase.table('events').select('*').execute()
        return jsonify(response.data), 200
    except Exception as error:
        return api_error_response(error)


@app.route('/api/events/<event_id>', methods=['GET', 'PATCH', 'DELETE', 'OPTIONS'])
def get_event(event_id):
    if request.method == 'OPTIONS':
        return '', 204

    if request.method == 'PATCH':
        data = request.get_json(silent=True) or {}
        data.pop('id', None)
        try:
            columns = event_table_columns()
            data, _ = normalize_event_fields(data, columns)
            if data.get('capacity') is not None:
                registration_count = (
                    supabase.table('registrations')
                    .select('id', count='exact')
                    .eq('event_id', event_id)
                    .execute()
                ).count or 0
                if int(data['capacity']) < registration_count:
                    return jsonify({"error": "Capacity cannot be lower than the current registration count"}), 409
            response = supabase.table('events').update(data).eq('id', event_id).execute()
            if not response.data:
                return jsonify({"error": "Event not found"}), 404
            return jsonify(response.data[0]), 200
        except Exception as error:
            return api_error_response(error)

    if request.method == 'DELETE':
        try:
            # Remove child rows first for schemas without ON DELETE CASCADE.
            supabase.table('registrations').delete().eq('event_id', event_id).execute()
            supabase.table('events').delete().eq('id', event_id).execute()
            return jsonify({"ok": True}), 200
        except Exception as error:
            return api_error_response(error)

    try:
        response = supabase.table('events').select('*').eq('id', event_id).limit(1).execute()
        if not response.data:
            return jsonify({"error": "Event not found"}), 404
        return jsonify(response.data[0]), 200
    except Exception as error:
        return api_error_response(error)


@app.route('/api/registrations', methods=['POST', 'OPTIONS'])
def create_registration():
    if request.method == 'OPTIONS':
        return '', 204

    data = request.get_json(silent=True) or {}
    user_id = data.get('user_id')
    event_id = data.get('event_id')

    if not user_id or not event_id:
        return jsonify({"error": "user_id and event_id are required"}), 400

    try:
        # Database function serializes concurrent attempts for the same event.
        response = supabase.rpc('register_for_event', {
            'p_user_id': user_id,
            'p_event_id': event_id,
        }).execute()
        data = response.data
        if isinstance(data, dict) and data.get('error'):
            status = 409 if data.get('code') in ('duplicate', 'full', 'closed') else 404
            return jsonify({"error": data['error']}), status
        if isinstance(data, list):
            data = data[0] if data else None
        if not data:
            return jsonify({"error": "Registration could not be created"}), 500
        return jsonify(data), 201
    except Exception as error:
        message = str(error)
        lowered = message.lower()
        missing_rpc = 'register_for_event' in lowered and any(
            marker in lowered for marker in ('pgrst202', 'schema cache', 'does not exist', 'could not find the function')
        )
        if missing_rpc:
            return jsonify({
                "error": "Registration setup is incomplete. Apply backend/migrations/20261231_register_for_event.sql in the Supabase SQL Editor, then try again."
            }), 503
        return jsonify({"error": message}), 500


@app.route('/api/registrations/<registration_id>', methods=['DELETE', 'OPTIONS'])
def delete_registration(registration_id):
    if request.method == 'OPTIONS':
        return '', 204
    user_id = request.args.get('user_id') or (request.get_json(silent=True) or {}).get('user_id')
    if not user_id:
        return jsonify({"error": "user_id is required"}), 400
    try:
        response = (supabase.table('registrations').delete().eq('id', registration_id)
                    .eq('user_id', user_id).execute())
        if not response.data:
            return jsonify({"error": "Registration not found"}), 404
        return jsonify({"ok": True}), 200
    except Exception as error:
        return api_error_response(error)


@app.route('/api/me/registrations', methods=['GET', 'OPTIONS'])
def get_my_registrations():
    if request.method == 'OPTIONS':
        return '', 204

    user_id = request.args.get('user_id')
    if not user_id:
        user_id = request.headers.get('X-User-ID')
    if not user_id:
        return jsonify({"error": "user_id query parameter or X-User-ID header is required"}), 400

    try:
        response = (
            supabase.table('registrations')
            .select('*')
            .eq('user_id', user_id)
            .execute()
        )
        return jsonify(response.data), 200
    except Exception as error:
        return api_error_response(error)


@app.route('/api/events/<event_id>/registrations', methods=['GET', 'OPTIONS'])
def get_event_registrations(event_id):
    if request.method == 'OPTIONS':
        return '', 204

    try:
        response = (
            supabase.table('registrations')
            .select('*, users(*)')
            .eq('event_id', event_id)
            .execute()
        )
        return jsonify(response.data), 200
    except Exception as error:
        return jsonify({"error": str(error)}), 500

if __name__ == '__main__':
    app.run(
        host='0.0.0.0',
        port=int(os.environ.get('PORT', 5000)),
        debug=os.environ.get('FLASK_DEBUG', '0') == '1',
    )

import os
from flask import Flask, jsonify, request
from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)

supabase: Client = create_client(
    os.environ["SUPABASE_URL"],
    os.environ["SUPABASE_PUBLISHABLE_KEY"],
)

@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return response


@app.route('/')
def index():
    return jsonify({"status": "CampusConnect API is running"})


@app.route('/api/events', methods=['GET', 'OPTIONS'])
def get_events():
    if request.method == 'OPTIONS':
        return '', 204

    try:
        response = supabase.table('events').select('*').execute()
        return jsonify(response.data), 200
    except Exception as error:
        return jsonify({"error": str(error)}), 500


@app.route('/api/events/<event_id>', methods=['GET', 'OPTIONS'])
def get_event(event_id):
    if request.method == 'OPTIONS':
        return '', 204

    try:
        response = supabase.table('events').select('*').eq('id', event_id).limit(1).execute()
        if not response.data:
            return jsonify({"error": "Event not found"}), 404
        return jsonify(response.data[0]), 200
    except Exception as error:
        return jsonify({"error": str(error)}), 500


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
        event_response = supabase.table('events').select('id,capacity,status').eq('id', event_id).limit(1).execute()
        if not event_response.data:
            return jsonify({"error": "Event not found"}), 404

        event = event_response.data[0]
        if event.get('status') not in (None, 'open', 'active'):
            return jsonify({"error": "Event is not open for registration"}), 409

        duplicate_response = (
            supabase.table('registrations')
            .select('id')
            .eq('event_id', event_id)
            .eq('user_id', user_id)
            .limit(1)
            .execute()
        )
        if duplicate_response.data:
            return jsonify({"error": "Already registered"}), 409

        count_response = (
            supabase.table('registrations')
            .select('id', count='exact')
            .eq('event_id', event_id)
            .execute()
        )
        registered_count = count_response.count or 0
        capacity = event.get('capacity')
        if capacity is not None and registered_count >= capacity:
            return jsonify({"error": "Event is full"}), 409

        create_response = (
            supabase.table('registrations')
            .insert({"user_id": user_id, "event_id": event_id})
            .execute()
        )
        if not create_response.data:
            return jsonify({"error": "Registration could not be created"}), 500

        return jsonify(create_response.data[0]), 201
    except Exception as error:
        return jsonify({"error": str(error)}), 500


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
        return jsonify({"error": str(error)}), 500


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
from flask import Flask, render_template, request, jsonify, make_response
import os
from openai import OpenAI

app = Flask(__name__)

STEPFUN_API_KEY = os.environ.get("STEPFUN_API_KEY", "")

client = OpenAI(
    api_key=STEPFUN_API_KEY if STEPFUN_API_KEY else "placeholder",
    base_url="https://api.stepfun.com/v1"
)

# Use None so frontend can tell "not received yet" vs real 0 value
latest_data = {
    "mq135": None, "mq4": None,
    "hum": None,   "temp": None,
    "r": None,     "g": None, "b": None,
    "ai_analysis": "Waiting for sensor data..."
}

# Add CORS headers to ALL responses (no external library needed)
@app.after_request
def add_cors(response):
    response.headers["Access-Control-Allow-Origin"]  = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return response

@app.route('/')
def index():
    return render_template('index.html')

# Keep-alive route so Render free tier doesn't sleep
@app.route('/ping')
def ping():
    return "pong", 200

# ESP32 posts here
@app.route('/update', methods=['POST', 'OPTIONS'])
def update():
    if request.method == 'OPTIONS':
        return make_response('', 204)
    global latest_data
    data = request.get_json(silent=True, force=True)
    if data:
        latest_data.update(data)
        print(f"[ESP32 OK] {data}", flush=True)
        return "OK", 200
    print(f"[ESP32 RAW] {request.data}", flush=True)
    return "Bad Request", 400

# Browser polls this every 5s
@app.route('/get_data')
def get_data():
    return jsonify(latest_data)

# AI analysis
@app.route('/analyze', methods=['POST'])
def analyze():
    global latest_data

    if not STEPFUN_API_KEY:
        msg = "⚠️ STEPFUN_API_KEY not set. Add it in Render → Environment Variables."
        latest_data["ai_analysis"] = msg
        return jsonify({"ai_analysis": msg})

    if latest_data.get("mq135") is None:
        msg = "⚠️ No sensor data yet. Make sure ESP32 is powered and connected."
        latest_data["ai_analysis"] = msg
        return jsonify({"ai_analysis": msg})

    try:
        response = client.chat.completions.create(
            model="step-3-5-flash",
            messages=[
                {"role": "system", "content": (
                    "You are a food safety analyst. Analyze MQ135 (CO2/Ammonia), "
                    "MQ4 (Methane), Temperature (C), Humidity (%), RGB colour. "
                    "Give a 2-sentence verdict: FRESH or SPOILING?"
                )},
                {"role": "user", "content": f"Sensor Readings: {latest_data}"}
            ],
            max_tokens=150
        )
        latest_data["ai_analysis"] = response.choices[0].message.content
    except Exception as e:
        latest_data["ai_analysis"] = f"AI Error: {str(e)}"

    return jsonify({"ai_analysis": latest_data["ai_analysis"]})

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000)

import os
import json
import math
import urllib.request
import urllib.error

from http.server import BaseHTTPRequestHandler, HTTPServer


# ================================================
# 1. CONFIGURATION DU PYTHON BRIDGE
# ================================================

PORT = 8765

SUPABASE_URL = (
    "https://sjkbsyyavegwagqdwrcn.supabase.co"
)

# Edge Function existante pour RFID
RFID_FUNCTION_URL = (
    SUPABASE_URL + "/functions/v1/rfid-scan"
)

# Nouvelle Edge Function pour DHT22
ENVIRONMENT_FUNCTION_URL = (
    SUPABASE_URL + "/functions/v1/classroom-environment"
)

# Token secret configure sur le PC
DEVICE_TOKEN = os.environ.get("DEVICE_TOKEN")


# ================================================
# 2. CLASSE DU SERVEUR LOCAL
# ================================================

class Bridge(BaseHTTPRequestHandler):

    # ============================================
    # 3. REPONSE JSON VERS ESP32
    # ============================================

    def send_json(self, status, data):

        body = json.dumps(data).encode("utf-8")

        self.send_response(status)

        self.send_header(
            "Content-Type",
            "application/json"
        )

        self.send_header(
            "Content-Length",
            str(len(body))
        )

        self.end_headers()

        self.wfile.write(body)

    # ============================================
    # 4. TRANSMISSION HTTPS VERS SUPABASE
    # ============================================

    def forward_to_supabase(self, url, body):

        request = urllib.request.Request(
            url,
            data=body,
            headers={
                "Content-Type": "application/json",
                "x-device-token": DEVICE_TOKEN
            },
            method="POST"
        )

        try:
            with urllib.request.urlopen(
                request,
                timeout=15
            ) as response:

                status = response.status
                result = response.read()

        except urllib.error.HTTPError as error:

            # Conserver les reponses HTTP de Supabase
            status = error.code
            result = error.read()

        self.send_response(status)

        self.send_header(
            "Content-Type",
            "application/json"
        )

        self.send_header(
            "Content-Length",
            str(len(result))
        )

        self.end_headers()

        self.wfile.write(result)

    # ============================================
    # 5. VALIDATION DES REQUETES RFID
    # ============================================

    def validate_rfid(self, data):

        uid = data.get("uid", "")
        room = data.get("classroom", "")
        direction = data.get("direction", "")

        if (
            not isinstance(uid, str)
            or len(uid) not in (8, 14, 20)
            or any(
                c not in "0123456789abcdefABCDEF"
                for c in uid
            )
            or room != "B12"
            or direction not in (
                "ENTRY",
                "EXIT",
                "AUTO"
            )
        ):
            raise ValueError("Invalid RFID request")

    # ============================================
    # 6. NOUVEAU : VALIDATION DU DHT22
    # ============================================

    def validate_environment(self, data):

        room = data.get("classroom", "")
        temperature = data.get("temperature")
        humidity = data.get("humidity")

        if room != "B12":
            raise ValueError("Invalid classroom")

        # Refuser les valeurs absentes, textes
        # et valeurs booleennes
        if (
            type(temperature) not in (int, float)
            or type(humidity) not in (int, float)
        ):
            raise ValueError("Invalid measurements")

        # Refuser NaN et Infinity
        if (
            not math.isfinite(temperature)
            or not math.isfinite(humidity)
        ):
            raise ValueError("Non-finite measurements")

        # Plages physiques du DHT22
        if not (-40 <= temperature <= 80):
            raise ValueError("Invalid temperature")

        if not (0 <= humidity <= 100):
            raise ValueError("Invalid humidity")

    # ============================================
    # 7. RECEPTION DES REQUETES ESP32
    # ============================================

    def do_POST(self):

        # Accepter uniquement les deux endpoints
        if self.path not in (
            "/scan",
            "/environment"
        ):
            self.send_json(
                404,
                {
                    "ok": False,
                    "reason": "ENDPOINT_NOT_FOUND"
                }
            )
            return

        try:
            length = int(
                self.headers.get(
                    "Content-Length",
                    "0"
                )
            )

            # Limiter la taille des requetes
            if length <= 0 or length > 1024:
                raise ValueError("Invalid body size")

            body = self.rfile.read(length)

            # Verifier le JSON
            data = json.loads(body)

            if not isinstance(data, dict):
                raise ValueError("Expected JSON object")

            # ------------------------------------
            # A. TRAITEMENT RFID
            # ------------------------------------

            if self.path == "/scan":

                self.validate_rfid(data)

                print("[RFID] Request received")

                self.forward_to_supabase(
                    RFID_FUNCTION_URL,
                    body
                )

            # ------------------------------------
            # B. NOUVEAU : TRAITEMENT DHT22
            # ------------------------------------

            elif self.path == "/environment":

                self.validate_environment(data)

                print(
                    "[DHT22] Room:",
                    data["classroom"]
                )

                print(
                    "[DHT22] Temperature:",
                    data["temperature"],
                    "C"
                )

                print(
                    "[DHT22] Humidity:",
                    data["humidity"],
                    "%"
                )

                self.forward_to_supabase(
                    ENVIRONMENT_FUNCTION_URL,
                    body
                )

        except (
            ValueError,
            json.JSONDecodeError
        ):

            self.send_json(
                400,
                {
                    "ok": False,
                    "reason": "INVALID_REQUEST"
                }
            )

        except Exception as error:

            print(
                "[BRIDGE] Error:",
                type(error).__name__
            )

            self.send_json(
                502,
                {
                    "ok": False,
                    "reason": "BRIDGE_ERROR"
                }
            )

    # ============================================
    # 8. DESACTIVER LES LOGS HTTP STANDARD
    # ============================================

    def log_message(self, format, *args):
        pass


# ================================================
# 9. DEMARRAGE DU SERVEUR
# ================================================

if not DEVICE_TOKEN:
    raise SystemExit(
        "DEVICE_TOKEN is not configured"
    )

server = HTTPServer(
    ("127.0.0.1", PORT),
    Bridge
)

print("====================================")
print("Smart Classroom Python Bridge")
print("====================================")
print(f"Port: {PORT}")
print("RFID endpoint: /scan")
print("DHT22 endpoint: /environment")
print("Ready for ESP32 requests")

server.serve_forever()

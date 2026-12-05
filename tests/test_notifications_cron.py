import json
import urllib.error
import urllib.request

API = [l.split("=", 1)[1].strip() for l in open("/app/frontend/.env") if l.startswith("REACT_APP_BACKEND_URL")][0] + "/api"


def cron(token, run_id):
    req = urllib.request.Request(API + "/cron/notifications", method="POST",
                                 data=json.dumps({"event": "schedule.triggered", "run_id": run_id, "data": None}).encode(),
                                 headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0", "X-Webhook-Id": run_id,
                                          **({"Authorization": "Bearer " + token} if token else {})})
    try:
        return urllib.request.urlopen(req).status
    except urllib.error.HTTPError as e:
        return e.code

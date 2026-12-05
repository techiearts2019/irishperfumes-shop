import json
import os
import subprocess
import urllib.error
import urllib.request



def secret(name):
    if not os.environ.get(name):
        from dotenv import load_dotenv
        load_dotenv("/app/backend/.env")
    if os.environ.get(name):
        return os.environ[name]
    for pid in subprocess.run(["pgrep", "-f", "uvicorn"], capture_output=True, text=True).stdout.split():
        try:
            for kv in open(f"/proc/{pid}/environ", "rb").read().split(b"\0"):
                if kv.startswith(name.encode() + b"="):
                    return kv.split(b"=", 1)[1].decode()
        except OSError:
            pass
    raise SystemExit(name + " missing")


class _SyncTable:
    def __init__(self, loop, table):
        self.loop, self.table = loop, table

    def find(self, flt=None, projection=None):
        return self.loop.run_until_complete(self.table.find(flt, projection).to_list(None))

    def delete_one(self, flt):
        return self.delete_many(flt)

    def __getattr__(self, name):
        fn = getattr(self.table, name)
        return lambda *a, **k: self.loop.run_until_complete(fn(*a, **k))


class _SyncDB:
    """Blocking access to the store's MySQL tables for test scripts."""
    def __init__(self):
        import asyncio
        import sys
        sys.path.insert(0, "/app/backend")
        for name in ("MYSQL_HOST", "MYSQL_PORT", "MYSQL_DATABASE", "MYSQL_USER", "MYSQL_PASSWORD"):
            os.environ[name] = secret(name)
        from mysql_store import Store
        self.loop, self.store = asyncio.new_event_loop(), Store()

    def __getattr__(self, name):
        return _SyncTable(self.loop, self.store[name])


def test_db():
    return _SyncDB()


SK = secret("CLERK_SECRET_KEY")
API = [line.split("=", 1)[1].strip() for line in open("/app/frontend/.env") if line.startswith("REACT_APP_BACKEND_URL")][0] + "/api"


def bapi(path, body):
    req = urllib.request.Request("https://api.clerk.com/v1" + path, data=json.dumps(body).encode(), method="POST",
                                 headers={"Authorization": "Bearer " + SK, "Content-Type": "application/json", "User-Agent": "emergent-test"})
    return json.load(urllib.request.urlopen(req))


def bget(path):
    req = urllib.request.Request("https://api.clerk.com/v1" + path, headers={"Authorization": "Bearer " + SK, "User-Agent": "emergent-test"})
    return json.load(urllib.request.urlopen(req))


def user(email):
    found = bget("/users?email_address=" + urllib.request.quote(email))
    u = found[0] if found else bapi("/users", {"email_address": [email], "password": "Test-pass-12345!", "skip_password_checks": True})
    s = bapi("/sessions", {"user_id": u["id"]})
    return u, bapi(f"/sessions/{s['id']}/tokens", {"expires_in_seconds": 1200})["jwt"]


def call(method, path, token=None, body=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0 emergent-test", **({"Authorization": "Bearer " + token} if token else {})})
    try:
        with urllib.request.urlopen(req) as r:
            raw = r.read()
            try:
                return r.status, json.loads(raw)
            except ValueError:
                return r.status, raw.decode()[:200]
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw or b"{}")
        except ValueError:
            return e.code, raw.decode()[:200]


if __name__ == "__main__":
    import sys
    mode = sys.argv[1] if len(sys.argv) > 1 else "tokens"
    au, at = user("admin+clerk_test@example.com")
    mu, mt = user("shopper+clerk_test@example.com")
    print(json.dumps({"admin_id": au["id"], "member_id": mu["id"], "admin_token": at, "member_token": mt}))

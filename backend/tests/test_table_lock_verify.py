# Iteration 5: staff table-lock verify-code endpoint (correct/incorrect/customer/lockout) + staff request to chosen table
import os, subprocess, json, requests, pytest
from pymongo import MongoClient

BASE = os.environ.get("REACT_APP_BACKEND_URL") or open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split()[0]
BASE = BASE.rstrip("/") + "/api"


def _env(k):
    for line in open("/app/backend/.env"):
        if line.startswith(k + "="):
            return line.split("=", 1)[1].strip().strip('"')


@pytest.fixture(scope="module")
def st():
    subprocess.run(["python3", "/app/tests/desk_setup.py", "setup"], check=True, capture_output=True)
    s = json.load(open("/tmp/desk_state.json"))
    yield s
    db = MongoClient(_env("MONGO_URL"))[_env("DB_NAME")]
    db.login_attempts.delete_many({"identifier": {"$regex": f"^verify:{s['rid']}:"}})
    subprocess.run(["python3", "/app/tests/desk_setup.py", "teardown"], check=True)


@pytest.fixture(scope="module")
def rh(st):
    t = requests.post(f"{BASE}/auth/restaurant/login", json={"restaurant_code": st["code"], "password": st["password"]}).json()["token"]
    return {"Authorization": f"Bearer {t}"}


def test_verify_correct(st, rh):
    r = requests.post(f"{BASE}/staff/verify-code", json={"restaurant_code": st["code"]}, headers=rh)
    assert r.status_code == 200 and r.json() == {"ok": True}


def test_verify_correct_with_spaces(st, rh):
    r = requests.post(f"{BASE}/staff/verify-code", json={"restaurant_code": f"  {st['code']} "}, headers=rh)
    assert r.status_code == 200


def test_verify_incorrect(rh):
    r = requests.post(f"{BASE}/staff/verify-code", json={"restaurant_code": "000000"}, headers=rh)
    assert r.status_code == 400 and r.json()["detail"] == "Incorrect Restaurant ID"


def test_verify_customer_device_forbidden(st):
    r = requests.post(f"{BASE}/staff/verify-code", json={"restaurant_code": st["code"]},
                      headers={"Authorization": f"Bearer {st['device_token']}"})
    assert r.status_code == 403


def test_verify_no_auth():
    r = requests.post(f"{BASE}/staff/verify-code", json={"restaurant_code": "100001"})
    assert r.status_code == 401


def test_verify_missing_body(rh):
    r = requests.post(f"{BASE}/staff/verify-code", json={}, headers=rh)
    assert r.status_code == 422


def test_staff_request_to_chosen_table(st, rh):
    r = requests.post(f"{BASE}/staff/requests", json={"type": "waiter", "table_id": st["tables"]["2"]}, headers=rh)
    assert r.status_code in (200, 201), r.text
    body = r.json()
    assert body["table_id"] == st["tables"]["2"]
    lst = requests.get(f"{BASE}/staff/requests", headers=rh)
    assert lst.status_code == 200
    items = lst.json() if isinstance(lst.json(), list) else lst.json().get("requests", [])
    assert any(x["id"] == body["id"] for x in items)


def test_verify_lockout_after_8(st, rh):
    # one wrong attempt already from test_verify_incorrect; do 7 more -> total 8
    codes = []
    for _ in range(7):
        codes.append(requests.post(f"{BASE}/staff/verify-code", json={"restaurant_code": "999999"}, headers=rh).status_code)
    assert all(c == 400 for c in codes), codes
    r = requests.post(f"{BASE}/staff/verify-code", json={"restaurant_code": st["code"]}, headers=rh)
    assert r.status_code == 429, r.text

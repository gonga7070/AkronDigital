# Restaurant session persistence: long tokens, password/ID change doesn't revoke, inactive does
import os, time, base64, json, subprocess
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
OWNER = {"email": "goncaloc007@gmail.com", "password": "TableOwner#2026"}


def jwt_payload(t):
    p = t.split(".")[1]
    p += "=" * (-len(p) % 4)
    return json.loads(base64.urlsafe_b64decode(p))


@pytest.fixture(scope="module")
def owner():
    r = requests.post(f"{API}/auth/admin/login", json=OWNER)
    assert r.status_code == 200
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {r.json()['token']}"
    return s


@pytest.fixture(scope="module")
def rest(owner):
    r = owner.post(f"{API}/admin/restaurants", json={"name": "TEST_SignoutAPI", "table_count": 3})
    assert r.status_code in (200, 201), r.text
    d = r.json()
    rid = d.get("id") or d.get("restaurant", {}).get("id")
    creds = d.get("credentials", d)
    info = {"rid": rid, "code": creds["restaurant_code"], "password": creds["password"]}
    yield info
    cur = owner.get(f"{API}/admin/restaurants/{rid}").json()
    owner.post(f"{API}/admin/restaurants/{rid}/delete", json={"restaurant_code": cur.get("code", info["code"])})


def login(code, pw):
    return requests.post(f"{API}/auth/restaurant/login", json={"restaurant_code": code, "password": pw})


def overview(tok):
    return requests.get(f"{API}/staff/overview", headers={"Authorization": f"Bearer {tok}"})


class TestSession:
    def test_token_365_days(self, rest):
        r = login(rest["code"], rest["password"])
        assert r.status_code == 200
        p = jwt_payload(r.json()["token"])
        days = (p["exp"] - time.time()) / 86400
        assert 364 < days <= 366, days

    def test_password_change_keeps_session(self, owner, rest):
        tok = login(rest["code"], rest["password"]).json()["token"]
        new_pw = "TEST_NewPass#12345"
        r = owner.put(f"{API}/admin/restaurants/{rest['rid']}/credentials", json={"password": new_pw})
        assert r.status_code == 200, r.text
        rest["password"] = new_pw
        assert overview(tok).status_code == 200
        assert login(rest["code"], new_pw).status_code == 200
        assert login(rest["code"], "wrongwrongwrong").status_code == 401

    def test_reset_password_keeps_session(self, owner, rest):
        tok = login(rest["code"], rest["password"]).json()["token"]
        r = owner.post(f"{API}/admin/restaurants/{rest['rid']}/reset-password")
        assert r.status_code == 200
        rest["password"] = r.json()["password"]
        assert overview(tok).status_code == 200

    def test_code_change_keeps_session(self, owner, rest):
        tok = login(rest["code"], rest["password"]).json()["token"]
        code = owner.get(f"{API}/admin/restaurants/{rest['rid']}/random-code").json()["code"]
        r = owner.put(f"{API}/admin/restaurants/{rest['rid']}/credentials", json={"code": code})
        assert r.status_code == 200, r.text
        assert r.json()["code"] == code
        rest["code"] = code
        assert overview(tok).status_code == 200
        assert login(code, rest["password"]).status_code == 200

    def test_inactive_blocks_then_active_restores(self, owner, rest):
        tok = login(rest["code"], rest["password"]).json()["token"]
        r = owner.put(f"{API}/admin/restaurants/{rest['rid']}", json={"status": "inactive"})
        assert r.status_code == 200, r.text
        o = overview(tok)
        assert o.status_code == 403
        assert "not active" in o.json()["detail"]
        assert login(rest["code"], rest["password"]).status_code == 403
        r = owner.put(f"{API}/admin/restaurants/{rest['rid']}", json={"status": "active"})
        assert r.status_code == 200
        assert overview(tok).status_code == 200
        assert login(rest["code"], rest["password"]).status_code == 200

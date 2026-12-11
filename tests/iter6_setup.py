# Iteration 6 helper: add items + paired customer iPad to the UI-created TEST_ restaurant; teardown deletes it
import json, sys, requests

BASE = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split()[0].rstrip("/") + "/api"
STATE = "/tmp/iter6_state.json"


def admin():
    t = requests.post(f"{BASE}/auth/admin/login", json={"email": "goncaloc007@gmail.com", "password": "TableOwner#2026"}).json()["token"]
    return {"Authorization": f"Bearer {t}"}


def setup(rid, code, pw):
    h = admin()
    menu = requests.get(f"{BASE}/admin/restaurants/{rid}/menu", headers=h).json()
    cats = {c["name"]: c["id"] for c in menu["categories"]}
    pan = requests.post(f"{BASE}/admin/restaurants/{rid}/items", json={"category_id": cats["Brunch"], "name": "TEST_Pancakes", "price": 9}, headers=h).json()
    burger = requests.post(f"{BASE}/admin/restaurants/{rid}/items", json={"category_id": cats["Mains"], "name": "TEST_Burger", "price": 12}, headers=h).json()
    smo = requests.post(f"{BASE}/admin/restaurants/{rid}/items", json={"category_id": cats["Smoothies"], "name": "TEST_Mango", "price": 5}, headers=h).json()
    setup_ = requests.get(f"{BASE}/admin/restaurants/{rid}/setup", headers=h).json()
    tables = {t["number"]: t["id"] for t in setup_["tables"]}
    dev = requests.post(f"{BASE}/admin/restaurants/{rid}/devices", json={"kind": "customer", "table_id": tables["1"], "label": "TEST_T1"}, headers=h).json()
    pair = requests.post(f"{BASE}/devices/pair", json={"code": dev["pair_code"]}).json()
    rtok = requests.post(f"{BASE}/auth/restaurant/login", json={"restaurant_code": code, "password": pw}).json()["token"]
    st = {"rid": rid, "code": code, "password": pw, "tables": tables, "pancakes": pan["id"], "burger": burger["id"], "mango": smo["id"],
          "device_token": pair.get("token"), "rest_token": rtok}
    json.dump(st, open(STATE, "w"))
    print(json.dumps(st, indent=1))


def teardown():
    st = json.load(open(STATE))
    print(requests.post(f"{BASE}/admin/restaurants/{st['rid']}/delete", json={"restaurant_code": st["code"]}, headers=admin()).json())


if __name__ == "__main__":
    {"setup": lambda: setup(*sys.argv[2:5]), "teardown": teardown}[sys.argv[1]]()

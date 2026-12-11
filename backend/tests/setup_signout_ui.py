# Helper: create/delete TEST_Signout restaurant with menu for UI testing. Usage: python setup_signout_ui.py create|delete
import os, sys, json, requests
API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
s = requests.Session()
s.headers["Authorization"] = "Bearer " + s.post(f"{API}/auth/admin/login", json={"email": "goncaloc007@gmail.com", "password": "TableOwner#2026"}).json()["token"]
if sys.argv[1] == "create":
    d = s.post(f"{API}/admin/restaurants", json={"name": "TEST_Signout", "table_count": 3}).json()
    rid = d.get("id") or d.get("restaurant", {}).get("id")
    creds = d.get("credentials", d)
    for kind, names in (("food", ["Starters", "Mains", "Desserts", "Sides", "Specials of the house", "Grill", "Pasta and Risotto"]), ("drink", ["Wines", "Beers"]), ("kids", ["Kids mains"])):
        for n in names:
            c = s.post(f"{API}/admin/restaurants/{rid}/categories", json={"name": n, "kind": kind}).json()
            s.post(f"{API}/admin/restaurants/{rid}/items", json={"category_id": c["id"], "name": f"TEST_{n} item", "price": 9.5})
    out = {"rid": rid, "code": creds["restaurant_code"], "password": creds["password"]}
    json.dump(out, open("/tmp/test_signout.json", "w"))
    print(out)
else:
    info = json.load(open("/tmp/test_signout.json"))
    cur = s.get(f"{API}/admin/restaurants/{info['rid']}").json()
    print(s.post(f"{API}/admin/restaurants/{info['rid']}/delete", json={"restaurant_code": cur["code"]}).text)

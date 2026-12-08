"""Sahte Instagram sunucusu — gerçek Instagram'a dokunmadan uçtan uca test için.

Aralık 2026 davranışını taklit eder:
  GET  /<ad>/                    profil sayfası: varsa JSON'lu HTML, yoksa 404 + "Sorry, this page isn't available"
  GET  /accounts/emailsignup/    kayıt sayfası: csrftoken çerezi + LSD jetonu + kullanıcı adı kutusu.
                                 Kutudan çıkınca (blur) sayfa JS'i /api/graphql'e
                                 useCAARegistrationFieldValidationQuery gönderir (gerçek site gibi).
  POST /api/graphql              xfb_caa_registration_field_validation döner.
Durumlar: taken (profil var) | free (alınabilir) | held (profil yok, ad tutuluyor) | invalid
Kontrol:
  POST /_mock/set        {"username": "oasis", "state": "free"}
  POST /_mock/throttle   {"l1_every": 0, "l2_after": 0}  (L1: her N'de 429; L2: N istekten sonra her şeyi reddet)
  POST /_mock/blind      {"on": true}   (L1 her şeye işaretsiz genel sayfa döner)
  GET  /_mock/stats
Çalıştırma: python scripts/mock_instagram.py --port 8790
"""
from __future__ import annotations

import argparse
import json
import secrets
from urllib.parse import parse_qs

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse

STATE: dict[str, str] = {}
CFG = {"default": "taken", "l1_every": 0, "l2_after": 0, "blind": False}
CNT = {"l1": 0, "l2": 0, "signup_page": 0, "l1_429": 0, "l2_refused_throttle": 0}
LSD = "AVq" + secrets.token_hex(6)

SIGNUP_HTML = """<!DOCTYPE html><html lang="en"><head><title>Sign up • Instagram</title>
<script type="application/json">{"define":[["LSD",[],{"token":"%(lsd)s"},323]],"client_revision":1012345678}</script>
</head><body><form>
<input aria-label="Mobile Number or Email" name="emailOrPhone">
<input aria-label="Full Name" name="fullName">
<input aria-label="Username" name="username" autocomplete="username">
<input aria-label="Password" name="password" type="password">
</form><div id="msg"></div>
<script>
const u = document.querySelector("input[name=username]");
function csrf(){ const m=document.cookie.match(/csrftoken=([^;]+)/); return m?m[1]:""; }
u.addEventListener("blur", async () => {
  const variables = JSON.stringify({input:{fetch_username_suggestions:true,field_name:"USERNAME",
     username:{sensitive_string_value:u.value}},scale:1});
  const body = new URLSearchParams({av:"0",__d:"www",lsd:"%(lsd)s",
     fb_api_req_friendly_name:"useCAARegistrationFieldValidationQuery",variables,doc_id:"999"});
  const r = await fetch("/api/graphql",{method:"POST",body,headers:{
     "x-csrftoken":csrf(),"x-fb-lsd":"%(lsd)s","content-type":"application/x-www-form-urlencoded"}});
  document.getElementById("msg").textContent = await r.text();
});
</script></body></html>"""

PROFILE_HTML = """<!DOCTYPE html><html><head><title>%(u)s (@%(u)s) • Instagram photos and videos</title>
<meta property="al:android:url" content="instagram://user?username=%(u)s"></head><body>
<script type="application/json">{"require":[["ScheduledServerJS","handle",null,[{"__bbox":{"result":
{"data":{"xig_user_by_username":{"username":"%(u)s","pk":"123456789","full_name":"X"}}}}}]]]}</script>
</body></html>"""

NOT_FOUND_HTML = """<!DOCTYPE html><html><head><title>Instagram</title></head><body>
<h2>Sorry, this page isn't available.</h2><p>The link you followed may be broken, or the page may have
been removed.</p></body></html>"""

SHELL_HTML = "<!DOCTYPE html><html><head><title>Instagram</title></head><body><div id=root></div></body></html>"


def create_app(default_state: str = "taken") -> FastAPI:
    CFG["default"] = default_state
    app = FastAPI()

    def state_of(u: str) -> str:
        if len(u) >= 18:  # rastgele kontrol adları
            return STATE.get(u, "free")
        return STATE.get(u, CFG["default"])

    @app.get("/accounts/emailsignup/")
    async def signup_page():
        CNT["signup_page"] += 1
        r = HTMLResponse(SIGNUP_HTML % {"lsd": LSD})
        r.set_cookie("csrftoken", secrets.token_hex(16))
        return r

    @app.post("/api/graphql")
    async def graphql(request: Request):
        CNT["l2"] += 1
        raw = (await request.body()).decode()
        form = {k: v[0] for k, v in parse_qs(raw).items()}
        if request.headers.get("x-fb-lsd") != LSD or not request.headers.get("x-csrftoken"):
            return JSONResponse({"error": 1357004, "errorSummary": "Sorry, something went wrong"}, 400)
        if form.get("fb_api_req_friendly_name") != "useCAARegistrationFieldValidationQuery":
            return JSONResponse({"errors": [{"message": "unknown query"}]}, 400)
        u = json.loads(form["variables"])["input"]["username"]["sensitive_string_value"].lower()
        st = state_of(u)
        if CFG["l2_after"] and CNT["l2"] > CFG["l2_after"]:
            CNT["l2_refused_throttle"] += 1
            st = "held"  # kısıtlamada Instagram her adı reddeder
        if st == "free":
            v = {"status": "SUCCESS", "error": None}
        elif st == "invalid":
            v = {"status": "VALIDATION_ERROR",
                 "error": {"message": "Usernames can only use letters, numbers, underscores and periods."}}
        else:
            v = {"status": "VALIDATION_ERROR", "error": {"message": f"The username {u} is not available."}}
        return {"data": {"xfb_caa_registration_field_validation": v}, "extensions": {}}

    @app.get("/{username}/")
    async def profile(username: str):
        CNT["l1"] += 1
        u = username.lower()
        if CFG["l1_every"] and CNT["l1"] % CFG["l1_every"] == 0:
            CNT["l1_429"] += 1
            return HTMLResponse("", 429)
        if CFG["blind"]:
            return HTMLResponse(SHELL_HTML, 200)
        if state_of(u) == "taken" or u == "instagram":
            return HTMLResponse(PROFILE_HTML % {"u": u}, 200)
        return HTMLResponse(NOT_FOUND_HTML, 404)

    @app.post("/_mock/set")
    async def set_state(body: dict):
        STATE[body["username"].lower()] = body["state"]
        return {"ok": True}

    @app.post("/_mock/throttle")
    async def throttle(body: dict):
        CFG["l1_every"] = int(body.get("l1_every", 0))
        CFG["l2_after"] = int(body.get("l2_after", 0))
        CNT["l2"] = 0
        return {"ok": True}

    @app.post("/_mock/blind")
    async def blind(body: dict):
        CFG["blind"] = bool(body.get("on"))
        return {"ok": True}

    @app.get("/_mock/stats")
    async def stats():
        return {"counts": CNT, "cfg": CFG, "states": STATE}

    return app


def reset() -> None:
    STATE.clear()
    CFG.update({"default": "taken", "l1_every": 0, "l2_after": 0, "blind": False})
    for k in CNT:
        CNT[k] = 0


if __name__ == "__main__":
    import uvicorn

    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8790)
    ap.add_argument("--default", default="taken")
    a = ap.parse_args()
    uvicorn.run(create_app(a.default), host="127.0.0.1", port=a.port, log_level="warning")

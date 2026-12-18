#!/usr/bin/env python3
"""The two later edits to site/fake-data.js, as made on 2026-12-11: #5306 (OPORD 14's references, weather and
contacts, and its two signatures) and #5486 (the OFC signed a day later; file written compact)."""
import json, pathlib
H = pathlib.Path(__file__).resolve().parent.parent
# ---- #5306
F = H / "site/fake-data.js"
D = json.loads(F.read_text()[len("export default "):])
T = D["tables"]
cad = {c["id"]: c for c in T["cadets"]}
prof = {p["username"]: p for p in T["profiles"]}
op14 = next(o for o in T["opords"] if o["number"] == 14)
op14["refs"] = [{"title": "Fall Key Terrain Map", "url": "https://example.com/terrain"}, {"title": "LLAB Slides and Announcement Protocol", "url": "https://example.com/slides"},
                {"title": "Safety Protocol", "url": "https://example.com/safety"}, {"title": "LLAB 14 Timeline", "url": "https://example.com/timeline"},
                {"title": "RFF Protocol", "url": "https://example.com/rff"}, {"title": "Extra Drill Sign-Up", "url": "https://example.com/signup"}]
wx = {"conducted": "In-Person With Necessary Mitigation Measures In Place", "wx": "Mostly Cloudy", "hi": "41", "lo": "30", "precip": "0.05", "wind": "11-15", "sunrise": "0705", "sunset": "1611"}
for e in T["opord_events"]:
    if e["opord_id"] != op14["id"]: continue
    d = e["details"]
    if e["name"] == "PT 14.1":
        d.update(wx, uod_for="ALL", impact="Complete the workout within 24 hours at a suitable time and location. Contact your supervisor if you need an extension.",
                 contact="PFO: C/Quinlan; quinlan@example.com\nDPFO: C/Garrison; garrison@example.com", refs="PT 14.1 CONOP | https://example.com/pt141")
    if e["name"].startswith("LLAB 14"):
        d.pop("sob", None); d.update(wx, sob_gmc="11.1, 11.2", sob_poc="11.7", refs="LLAB 14 Training Plan CONOP | https://example.com/llab14", wx="Rain", precip="0.25", impact="")
        e["address"] = "Main gym, campus"
    if e["name"] == "Extra Drill":
        d.update(conducted=wx["conducted"], contact="CIC: C/Rocha; rocha@example.com")
    if e["name"] == "Holiday Social":
        d["nonpmt"] = "1"
whit = prof["whitaker"]; riv = next(p for p in T["profiles"] if p["display_name"] == "Capt Rivera")
c = cad[whit["cadet_id"]]
T["opord_signatures"] = [
    {"opord_id": op14["id"], "slot": "cwcc", "approved": True, "profile_id": whit["id"], "name": f'{c["first_name"]} {c["last_name"]}', "signed_at": "2026-12-04T21:50:14+00:00"},
    {"opord_id": op14["id"], "slot": "ofc", "approved": True, "profile_id": riv["id"], "name": riv["display_name"], "signed_at": "2026-12-04T18:31:49+00:00"},
]
F.write_text("export default " + json.dumps(D))
print("fixture:", c["first_name"], c["last_name"], "/", riv["display_name"])
# ---- #5486
p = F
s = open(p).read(); i, j = s.index("{"), s.rindex("}") + 1
D = json.loads(s[i:j])
for x in D["tables"]["opord_signatures"]:
    if x["slot"] == "ofc": x["signed_at"] = "2026-12-05T14:12:31+00:00"
open(p, "w").write(s[:i] + json.dumps(D, separators=(",", ":"), ensure_ascii=False) + s[j:])
print([(x["slot"], x["signed_at"]) for x in D["tables"]["opord_signatures"]])

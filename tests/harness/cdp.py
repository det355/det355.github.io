#!/usr/bin/env python3
"""Drive one headless Chrome over the DevTools pipe (no ports, no websockets)."""
import base64, fcntl, json, os, select, subprocess, tempfile, time

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
HERE = os.path.dirname(os.path.abspath(__file__))
SITE = f"file://{HERE}/site/index.html"
# The clock: pages start at the moment site/clock.js pins (Thu 10 Dec 2026, 10:00 New York time) in this time zone.
# HARNESS_NOW=<ISO time> starts every page at another moment (or "real"); HARNESS_TZ another zone.
TZ = os.environ.get("HARNESS_TZ", "America/New_York")
NOW = os.environ.get("HARNESS_NOW", "")
PIN = "2026-12-10T10:00:00-05:00"   # the same as site/clock.js
def _today():
    import datetime, zoneinfo
    if NOW == "real": return datetime.datetime.now(zoneinfo.ZoneInfo(TZ)).date()
    return datetime.datetime.fromisoformat(NOW or PIN).astimezone(zoneinfo.ZoneInfo(TZ)).date()
TODAY = _today()                    # "today" on the test page, as a datetime.date


class Chrome:
    def __init__(self):
        self.prof = tempfile.TemporaryDirectory()
        r1, w1 = os.pipe()  # we write w1, Chrome reads fd 3
        r2, w2 = os.pipe()  # Chrome writes fd 4, we read r2
        hi = lambda fd: fcntl.fcntl(fd, fcntl.F_DUPFD, 40)
        cr, cw, self.w, self.r = hi(r1), hi(w2), hi(w1), hi(r2)
        for fd in (r1, w1, r2, w2): os.close(fd)

        def pre():
            os.dup2(cr, 3); os.dup2(cw, 4)

        self.p = subprocess.Popen([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
                                   "--remote-debugging-pipe", "--no-first-run", "--no-default-browser-check",
                                   f"--user-data-dir={self.prof.name}", "about:blank"],
                                  preexec_fn=pre, close_fds=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env={**os.environ, "TZ": TZ})
        os.close(cr); os.close(cw)
        self.buf, self.n, self.events = b"", 0, []

    def _read(self, timeout):
        rd, _, _ = select.select([self.r], [], [], timeout)
        if not rd: return None
        chunk = os.read(self.r, 1 << 20)
        if not chunk: raise RuntimeError("chrome closed the pipe")
        self.buf += chunk
        return True

    def _msgs(self):
        while b"\0" in self.buf:
            raw, self.buf = self.buf.split(b"\0", 1)
            yield json.loads(raw)

    def send(self, method, params=None, session=None, timeout=30):
        self.n += 1; mid = self.n
        msg = {"id": mid, "method": method, "params": params or {}}
        if session: msg["sessionId"] = session
        os.write(self.w, json.dumps(msg).encode() + b"\0")
        end = time.time() + timeout
        while time.time() < end:
            for m in self._msgs():
                if m.get("id") == mid:
                    if "error" in m: raise RuntimeError(f"{method}: {m['error']}")
                    return m.get("result", {})
                self.events.append(m)
            self._read(0.2)
        raise TimeoutError(method)

    def pump(self):
        self._read(0)
        for m in self._msgs(): self.events.append(m)

    def close(self):
        try: self.send("Browser.close", timeout=5)
        except Exception: pass
        try: self.p.wait(5)
        except Exception: self.p.kill()
        try: self.prof.cleanup()
        except Exception: pass


class Page:
    def __init__(self, ch, width=1440, height=1000, light=False, mobile=False):
        self.ch = ch
        self.tid = ch.send("Target.createTarget", {"url": "about:blank"})["targetId"]
        self.s = ch.send("Target.attachToTarget", {"targetId": self.tid, "flatten": True})["sessionId"]
        for m in ("Runtime.enable", "Page.enable", "Log.enable"): ch.send(m, session=self.s)
        ch.send("Emulation.setTimezoneOverride", {"timezoneId": TZ}, session=self.s)
        ch.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": mobile}, session=self.s)
        ch.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-color-scheme", "value": "light" if light else "dark"}]}, session=self.s)
        if mobile: ch.send("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 5}, session=self.s)

    def go(self, who, route, extra=""):
        self.ch.events.clear()
        if NOW and "now=" not in extra: extra = f"{extra}&now={NOW}" if extra else f"now={NOW}"
        url = f"{SITE}?as={who}{'&' + extra if extra else ''}#/{route}"
        self.ch.send("Page.navigate", {"url": url}, session=self.s)

    def js(self, expr):
        r = self.ch.send("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": True}, session=self.s)
        if "exceptionDetails" in r: raise RuntimeError(r["exceptionDetails"].get("text"))
        return r.get("result", {}).get("value")

    STATE = """(() => { const v = document.querySelector('#view'); const h = v && (v.querySelector('h1') || document.querySelector('.gate h1'));
      return JSON.stringify({ h1: h ? h.textContent.replace(/\\s+/g,' ').trim() : null, busy: !!(v && v.querySelector('.sk[aria-busy]')),
        err: [...document.querySelectorAll('.harness-err')].map(x => x.textContent), title: document.title,
        kids: v ? v.children.length : 0 }); })()"""

    def settle(self, timeout=20, grace=0.6):
        end, st = time.time() + timeout, {}
        while time.time() < end:
            try: st = json.loads(self.js(self.STATE))
            except Exception: st = {}
            if st.get("err"): break
            if st.get("kids") and not st.get("busy") and st.get("h1"): time.sleep(grace); st = json.loads(self.js(self.STATE)); break
            time.sleep(0.15)
        else:
            st["timeout"] = True
        return st

    def problems(self):
        self.ch.pump(); out = []
        for m in self.ch.events:
            if m.get("sessionId") != self.s: continue
            p = m.get("params", {})
            if m["method"] == "Runtime.exceptionThrown":
                d = p["exceptionDetails"]; out.append("exception: " + ((d.get("exception") or {}).get("description") or d.get("text", "")))
            elif m["method"] == "Runtime.consoleAPICalled" and p.get("type") in ("error", "assert"):
                out.append("console." + p["type"] + ": " + " ".join(str(a.get("value", a.get("description", ""))) for a in p.get("args", [])))
            elif m["method"] == "Log.entryAdded" and p["entry"]["level"] == "error":
                out.append("log: " + p["entry"]["text"] + (" " + p["entry"].get("url", "") if p["entry"].get("url") else ""))
        return out

    def shot(self, path, full=False, el=None, pad=8):
        """PNG of the viewport; full=True the whole page; el="<css selector>" just that element, pad px around it."""
        params = {"format": "png"}
        if el:
            r = json.loads(self.js("(() => { const e = document.querySelector(%s); if (!e) return 'null'; e.scrollIntoView({ block: 'nearest' });"
                                   " const b = e.getBoundingClientRect(); return JSON.stringify({ x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height }); })()" % json.dumps(el)))
            if not r: raise RuntimeError(f"shot: nothing matches {el}")
            x, y = max(0, r["x"] - pad), max(0, r["y"] - pad)
            params.update({"captureBeyondViewport": True, "clip": {"x": x, "y": y, "width": r["x"] - x + r["w"] + pad, "height": r["y"] - y + r["h"] + pad, "scale": 1}})
        elif full:
            h = self.js("Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)")
            w = self.js("document.documentElement.clientWidth")
            params.update({"captureBeyondViewport": True, "clip": {"x": 0, "y": 0, "width": w, "height": h, "scale": 1}})
        data = self.ch.send("Page.captureScreenshot", params, session=self.s)["data"]
        os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
        with open(path, "wb") as f: f.write(base64.b64decode(data))

    def close(self):
        try: self.ch.send("Target.closeTarget", {"targetId": self.tid})
        except Exception: pass

// Test page clock (a classic script, so it runs before the app's modules). The fake data is built around the week
// of 7 Dec 2026, so the page's Date starts at Thursday 10 Dec 2026, 10:00 New York time, and ticks on from there:
// every page load starts at the same moment, "today" is that Thursday and "this week" is OPORD 14's.
//   ?now=2026-12-08T18:30:00-05:00   start at another moment instead
//   ?now=real                        the real clock
// The browser's time zone is set to America/New_York by cdp.py (keep the pin and the zone in step: cdp.NOW / cdp.TZ).
(() => {
  const PIN = "2026-12-10T10:00:00-05:00";
  const q = new URLSearchParams(location.search).get("now");
  if (q === "real") return;
  const start = Date.parse(q || PIN);
  if (Number.isNaN(start)) return;
  const Real = Date, shift = start - Real.now();
  const now = () => Real.now() + shift;
  function FakeDate(...a) {
    if (!new.target) return new Real(now()).toString();       // Date() called as a function gives a string
    return a.length ? new Real(...a) : new Real(now());
  }
  FakeDate.prototype = Real.prototype;
  FakeDate.now = now;
  FakeDate.parse = Real.parse;
  FakeDate.UTC = Real.UTC;
  window.Date = FakeDate;
  window.__clock = { start: new Real(start).toISOString(), real: false };
})();

// The National Weather Service forecast for the OPORD's weather row, from api.weather.gov: free, no key, open to
// browsers. /points/lat,lon finds the forecast office's grid square for the place. Its 12-hour forecast gives each
// day's words ("Mostly Cloudy"), high, overnight low and winds; its grid data gives the amount of precipitation.
// The forecast runs 7 days out, precipitation amounts about 3.
const API = "https://api.weather.gov";

async function get(url) {
  let r;
  try { r = await fetch(url); } catch { throw new Error("Tiger HQ couldn't reach the National Weather Service"); }
  if (r.status === 404) throw new Error("the National Weather Service has no forecast for the detachment's location (it covers the US only)");
  if (!r.ok) throw new Error(`the National Weather Service didn't answer (error ${r.status}), so try again in a minute`);
  return r.json().catch(() => { throw new Error("the National Weather Service's answer couldn't be read, so try again in a minute"); });
}

// One place's forecast, kept for 15 minutes. A failure isn't kept, so trying again asks again.
let kept = null;
export function getForecast(lat, lon) {
  const key = [lat, lon].map((x) => String(Math.round(x * 1e4) / 1e4)).join(","); // more than 4 decimals gets redirected
  if (kept && kept.key === key && Date.now() - kept.at < 9e5) return kept.p;
  const p = (async () => {
    const pt = (await get(`${API}/points/${key}`)).properties;
    const [fc, grid] = await Promise.all([get(pt.forecast), get(pt.forecastGridData).catch(() => null)]);
    const periods = (fc.properties && fc.properties.periods) || [];
    if (!periods.length) throw new Error("the National Weather Service sent an empty forecast, so try again in a minute");
    return { tz: pt.timeZone, periods, grid: grid ? grid.properties : null };
  })();
  kept = { key, at: Date.now(), p };
  p.catch(() => { if (kept && kept.p === p) kept = null; });
  return p;
}

// The first and last days with a daytime forecast ("YYYY-MM-DD"), or null.
export function forecastDays(f) {
  const d = f.periods.filter((p) => p.isDaytime).map((p) => p.startTime.slice(0, 10));
  return d.length ? [d[0], d[d.length - 1]] : null;
}

// One day's forecast (day: "YYYY-MM-DD" where the place is) the way the OPORD writes it, or null when the forecast
// doesn't cover the day. Only what's known comes back, as text: { wx, hi, lo, precip, wind }.
//   wx      the daytime forecast's words, "Mostly Cloudy"
//   hi, lo  °F; the low is the night before the day, so it's the morning's (the one PT runs in)
//   wind    mph, the way the paper OPORD writes winds/gusts: the forecast's top wind speed, then the gusts when it
//           gives them ("10 to 15 mph, with gusts as high as 26 mph" -> "15-26"; "5 to 10 mph" -> "10")
//   precip  the day's total in inches, "0.05"; left out when the grid data doesn't reach the end of the day
export function dayWeather(f, day) {
  const p = f.periods.find((x) => x.isDaytime && x.startTime.slice(0, 10) === day);
  if (!p) return null;
  const out = {}, hi = fahr(p.temperature, p.temperatureUnit);
  if (p.shortForecast) out.wx = p.shortForecast;
  if (hi != null) out.hi = String(hi);
  const night = f.periods.find((x) => !x.isDaytime && x.endTime.slice(0, 10) === day);
  const lo = night ? fahr(night.temperature, night.temperatureUnit) : gridLow(f, day);
  if (lo != null) out.lo = String(lo);
  const w = typeof p.windSpeed === "string" && p.windSpeed.match(/\d+/g), g = /gusts as high as (\d+)/i.exec(p.detailedForecast || "");
  if (w) { const top = Math.max(...w.map(Number)); out.wind = String(top) + (g && +g[1] > top ? "-" + g[1] : ""); }
  const pr = gridPrecip(f, day);
  if (pr != null) out.precip = pr;
  return out;
}

// A temperature in whole °F. Newer API versions may send { unitCode, value } instead of a number.
function fahr(t, unit) {
  if (t && typeof t === "object") { unit = t.unitCode; t = t.value; }
  return typeof t === "number" ? Math.round(/c$/i.test(unit || "") ? (t * 9) / 5 + 32 : t) : null;
}
// A grid value's time: "2026-12-11T12:00:00+00:00/PT13H" -> [start, end] in ms.
function span(vt) {
  const [s, d = ""] = vt.split("/"), a = Date.parse(s), m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(d) || [];
  return [a, a + ((+m[1] || 0) * 24 + (+m[2] || 0)) * 36e5 + (+m[3] || 0) * 6e4];
}
// The day and hour of a moment where the place is.
const fmts = {};
function localAt(tz, ms) {
  const f = (fmts[tz] ||= new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }));
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour };
}
// The grid's low for the night that ends on the morning of day (today's, once the 12-hour forecast has moved past it).
function gridLow(f, day) {
  const s = f.grid && f.grid.minTemperature;
  const v = s && (s.values || []).find((x) => { const l = localAt(f.tz, span(x.validTime)[1] - 1); return l.day === day && l.hour < 12; });
  return v ? fahr(v.value, s.uom) : null;
}
// The day's total precipitation in inches, if the grid has every hour of it (23 or 25 when the clocks change). Today
// counts from when the forecast was made.
function gridPrecip(f, day) {
  const s = f.grid && f.grid.quantitativePrecipitation;
  if (!s || !/mm$/.test(s.uom || "")) return null;
  const near = Date.parse(day), hours = new Set();
  let mm = 0, n = 0;
  for (const v of s.values || []) {
    const [a, b] = span(v.validTime), len = Math.round((b - a) / 36e5);
    if (v.value == null || !len || b < near - 864e5 || a > near + 2 * 864e5) continue;
    for (let i = 0; i < len; i++) {
      const l = localAt(f.tz, a + i * 36e5);
      if (l.day === day) { mm += v.value / len; n++; hours.add(l.hour); }
    }
  }
  const whole = n >= 23 && hours.has(0), today = day === localAt(f.tz, Date.now()).day;
  return n && hours.has(23) && (whole || today) ? (mm / 25.4).toFixed(2) : null;
}

// Sunrise and sunset for a place and a day, worked out in the browser: no network. The formulas are NOAA's
// (the solar calculator at gml.noaa.gov/grad/solcalc, after Meeus, Astronomical Algorithms). They agree with the
// US Naval Observatory to within a minute; tests/sun-test.mjs checks them.
//   sunTimes("2026-12-21", 38.8895, -77.0353, "America/New_York") -> { sunrise: "0723", sunset: "1650" }
// Times are 24-hour HHMM in the place's time zone (tz, an IANA name; this device's zone without one), so daylight
// saving is handled. Longitude is negative west. A day with no sunrise or sunset (near the poles) gives "".

const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;

// Julian day at 0h UTC of a calendar date.
function julianDay(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const a = Math.floor(y / 100), b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
}

// The sun's declination (degrees) and the equation of time (minutes) at t Julian centuries after J2000.0.
function sunAt(t) {
  const l0 = 280.46646 + t * (36000.76983 + 0.0003032 * t);   // geometric mean longitude
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);    // mean anomaly
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t); // eccentricity of Earth's orbit
  const c = Math.sin(rad(m)) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(rad(2 * m)) * (0.019993 - 0.000101 * t) + Math.sin(rad(3 * m)) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const lambda = l0 + c - 0.00569 - 0.00478 * Math.sin(rad(omega)); // apparent longitude
  const eps = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(rad(omega)); // obliquity
  const y = Math.tan(rad(eps) / 2) ** 2;
  const eqTime = 4 * deg(y * Math.sin(2 * rad(l0)) - 2 * e * Math.sin(rad(m)) + 4 * e * y * Math.sin(rad(m)) * Math.cos(2 * rad(l0))
    - 0.5 * y * y * Math.sin(4 * rad(l0)) - 1.25 * e * e * Math.sin(2 * rad(m)));
  return { decl: deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lambda)))), eqTime };
}

// Minutes after 0h UTC on Julian day jd when the sun's top edge meets the horizon (its center 0.833° below it, for
// refraction and the sun's radius), rising or setting. NaN when it doesn't rise or set that day.
function crossing(rise, jd, lat, lon) {
  const { decl, eqTime } = sunAt((jd - 2451545) / 36525);
  const cosH = Math.cos(rad(90.833)) / (Math.cos(rad(lat)) * Math.cos(rad(decl))) - Math.tan(rad(lat)) * Math.tan(rad(decl));
  if (!(cosH >= -1 && cosH <= 1)) return NaN;
  return 720 - 4 * (lon + (rise ? 1 : -1) * deg(Math.acos(cosH))) - eqTime;
}

export function sunTimes(day, lat, lon, tz) {
  const [y, m, d] = String(day).split("-").map(Number);
  const jd = julianDay(y, m, d);
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz || undefined, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const at = (rise) => {
    // NOAA's way: a first guess at 0h UTC, then once more at the time that guess gave.
    const t = crossing(rise, jd + crossing(rise, jd, lat, lon) / 1440, lat, lon);
    if (!Number.isFinite(t)) return "";
    const p = Object.fromEntries(fmt.formatToParts(Date.UTC(y, m - 1, d) + Math.round(t) * 60000).map((x) => [x.type, x.value]));
    return p.hour + p.minute;
  };
  return { sunrise: at(true), sunset: at(false) };
}

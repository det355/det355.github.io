// Unit tests for js/lib/sun.js. The expected times are the US Naval Observatory's (aa.usno.navy.mil, Rise and Set,
// to the minute), and the site's may differ from them by one minute. Run either way:
//   node tests/sun-test.mjs          (Node 22 or newer)
//   open tests/unit.html in a browser (from the live site, or any local web server)
import { sunTimes } from "../js/lib/sun.js";

const DC = [38.8895, -77.0353, "America/New_York"], DEN = [39.7392, -104.9903, "America/Denver"];
const PHX = [33.4484, -112.074, "America/Phoenix"], ANC = [61.2181, -149.9003, "America/Anchorage"];
// [what, day, place, USNO sunrise, USNO sunset]
const CASES = [
  ["Washington DC, summer solstice", "2026-06-21", DC, "0543", "2037"],
  ["Washington DC, winter solstice", "2026-12-21", DC, "0723", "1650"],
  ["Washington DC, last day of standard time", "2026-03-07", DC, "0632", "1807"],
  ["Washington DC, first day of daylight saving time", "2026-03-08", DC, "0730", "1908"],
  ["Denver, summer solstice", "2026-06-21", DEN, "0532", "2031"],
  ["Denver, winter solstice", "2026-12-21", DEN, "0718", "1639"],
  ["Denver, last day of daylight saving time", "2026-10-31", DEN, "0728", "1759"],
  ["Denver, first day of standard time", "2026-11-01", DEN, "0629", "1658"],
  ["Phoenix, which keeps standard time all year", "2026-03-08", PHX, "0648", "1831"],
  ["Anchorage, summer solstice (sunset after midnight UTC)", "2026-06-21", ANC, "0420", "2343"],
  ["Anchorage, winter solstice", "2026-12-21", ANC, "1014", "1541"],
  ["Washington DC, another year", "2031-09-15", DC, "0649", "1917"],
];

const lines = [];
let pass = 0, fail = 0;
const check = (name, ok, detail) => { ok ? pass++ : fail++; lines.push(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`); };
const mins = (s) => +s.slice(0, 2) * 60 + +s.slice(2);
const near = (got, want) => /^\d{4}$/.test(got) && Math.abs(mins(got) - mins(want)) <= 1;

for (const [what, day, [lat, lon, tz], rise, set] of CASES) {
  const got = sunTimes(day, lat, lon, tz);
  check(`${what}, ${day}`, near(got.sunrise, rise) && near(got.sunset, set), `sunrise ${got.sunrise} (USNO ${rise}), sunset ${got.sunset} (USNO ${set})`);
}

// Daylight saving moves the clock times by an hour overnight; the sun itself moves only a minute or two.
const before = sunTimes("2026-03-07", ...DC), after = sunTimes("2026-03-08", ...DC);
check("Washington DC: sunrise jumps about an hour later when daylight saving starts", Math.abs(mins(after.sunrise) - mins(before.sunrise) - 58) <= 1, `${before.sunrise} then ${after.sunrise}`);
const fallB = sunTimes("2026-10-31", ...DEN), fallA = sunTimes("2026-11-01", ...DEN);
check("Denver: sunset jumps about an hour earlier when daylight saving ends", Math.abs(mins(fallB.sunset) - mins(fallA.sunset) - 61) <= 1, `${fallB.sunset} then ${fallA.sunset}`);

// Above the Arctic Circle some days have no sunrise or sunset at all.
const UTQ = [71.2906, -156.7887, "America/Anchorage"];
const night = sunTimes("2026-12-21", ...UTQ), day = sunTimes("2026-06-21", ...UTQ);
check("Utqiagvik, polar night: no sunrise or sunset", night.sunrise === "" && night.sunset === "", JSON.stringify(night));
check("Utqiagvik, midnight sun: no sunrise or sunset", day.sunrise === "" && day.sunset === "", JSON.stringify(day));

// Without a time zone it uses this device's.
const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
check(`No time zone means this device's (${here})`, JSON.stringify(sunTimes("2026-06-21", 38.8895, -77.0353)) === JSON.stringify(sunTimes("2026-06-21", 38.8895, -77.0353, here)));
const bad = sunTimes("2026-06-21", NaN, NaN, "America/New_York");
check("A missing location gives blanks", bad.sunrise === "" && bad.sunset === "", JSON.stringify(bad));

const text = `sun.js\n${lines.join("\n")}\n${pass} passed, ${fail} failed`;
if (typeof document !== "undefined") { document.getElementById("out").textContent += text + "\n\n"; if (fail) document.title = "FAIL"; }
else { console.log(text); process.exitCode = fail ? 1 : 0; }

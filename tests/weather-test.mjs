// Unit tests for js/lib/weather.js: turning the National Weather Service's 12-hour forecast and grid data into the
// OPORD's weather row. The data is made up, in api.weather.gov's shape, for a place on New York time. Run either way:
//   node tests/weather-test.mjs      (Node 22 or newer)
//   open tests/unit.html in a browser (from the live site, or any local web server)
import { dayWeather, forecastDays } from "../js/lib/weather.js";

const P = (startTime, endTime, isDaytime, temperature, windSpeed, shortForecast, detailedForecast = "") =>
  ({ startTime, endTime, isDaytime, temperature, temperatureUnit: "F", windSpeed, shortForecast, detailedForecast });
const f = {
  tz: "America/New_York",
  periods: [
    P("2030-03-04T09:00:00-05:00", "2030-03-04T18:00:00-05:00", true, 41, "10 to 15 mph", "Mostly Cloudy", "Mostly cloudy, with a high near 41. Northwest wind 10 to 15 mph, with gusts as high as 26 mph."),
    P("2030-03-04T18:00:00-05:00", "2030-03-05T06:00:00-05:00", false, 28, "5 mph", "Partly Cloudy"),
    P("2030-03-05T06:00:00-05:00", "2030-03-05T18:00:00-05:00", true, { unitCode: "wmoUnit:degC", value: 10 }, "5 mph", "Sunny", "Sunny. Wind 5 mph, with gusts as high as 5 mph."),
    P("2030-03-05T18:00:00-05:00", "2030-03-06T06:00:00-05:00", false, 35, "Calm", "Cloudy"),
    P("2030-03-06T06:00:00-05:00", "2030-03-06T18:00:00-05:00", true, 55, "Calm", "Rain"),
  ],
  grid: {
    // This morning's low, from before the 12-hour forecast starts: -1 °C is 30 °F.
    minTemperature: { uom: "wmoUnit:degC", values: [{ validTime: "2030-03-04T08:00:00+00:00/PT6H", value: -1 }, { validTime: "2030-03-05T00:00:00+00:00/PT14H", value: -2 }] },
    // Every hour of 5 March, New York time: 1 + 0 + 2.54 + 0 + 5 = 8.54 mm, 0.34 in. 6 March has only its first hour.
    quantitativePrecipitation: { uom: "wmoUnit:mm", values: [
      { validTime: "2030-03-05T00:00:00+00:00/PT6H", value: 6 }, { validTime: "2030-03-05T06:00:00+00:00/PT6H", value: 0 },
      { validTime: "2030-03-05T12:00:00+00:00/PT6H", value: 2.54 }, { validTime: "2030-03-05T18:00:00+00:00/PT6H", value: 0 },
      { validTime: "2030-03-06T00:00:00+00:00/PT6H", value: 6 }] },
  },
};

const lines = [];
let pass = 0, fail = 0;
const same = (got, want, name) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; lines.push(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`); };

same(forecastDays(f), ["2030-03-04", "2030-03-06"], "forecastDays: the first and last days with a daytime forecast");
same(dayWeather(f, "2030-03-04"), { wx: "Mostly Cloudy", hi: "41", lo: "30", wind: "15-26" },
  "4 Mar: words and high from the day, low from the grid's morning low, winds 15 gusting 26, no precip amount yet");
same(dayWeather(f, "2030-03-05"), { wx: "Sunny", hi: "50", lo: "28", wind: "5", precip: "0.34" },
  "5 Mar: high given in °C, low from the night before, gusts no stronger than the wind left off, the day's precip");
same(dayWeather(f, "2030-03-06"), { wx: "Rain", hi: "55", lo: "35" }, "6 Mar: calm wind left blank, grid stops after the first hour so no precip");
same(dayWeather(f, "2030-03-03"), null, "3 Mar, before the forecast: nothing");
same(dayWeather(f, "2030-03-07"), null, "7 Mar, after it: nothing");
same(dayWeather({ ...f, grid: null }, "2030-03-04"), { wx: "Mostly Cloudy", hi: "41", wind: "15-26" }, "Without grid data: no morning low and no precip");

const text = `weather.js\n${lines.join("\n")}\n${pass} passed, ${fail} failed`;
if (typeof document !== "undefined") { document.getElementById("out").textContent += text + "\n\n"; if (fail) document.title = "FAIL"; }
else { console.log(text); process.exitCode = fail ? 1 : 0; }

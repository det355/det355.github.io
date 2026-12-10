// The one piece of decoration: the P-40 Warhawk's shark-mouth nose art (nose to the right), on the Next-up card
// and the sign-in page. Generated from a Bezier outline with teeth spaced along the lips. Purely decorative.
export const SHARK = '<svg class="shark" viewBox="0 0 320 220" preserveAspectRatio="xMaxYMax meet" aria-hidden="true"><path d="M322 30C268 36 176 70 60 120C150 154 248 186 322 198Z" fill="#C8302B"/><path d="M322 84C278 88 206 104 138 121C204 138 270 152 322 156Z" fill="#3B1512"/><path d="M318.7 30.4L314.1 43.9L305.6 32.5ZM305.6 32.5L301.1 47.0L291.2 35.4ZM291.2 35.4L286.8 50.9L275.7 39.3ZM275.7 39.3L271.2 55.5L258.9 44.0ZM258.9 44.0L254.4 60.9L241.1 49.5ZM241.1 49.5L236.3 66.9L222.1 55.8ZM222.1 55.8L217.1 73.6L202.1 62.8ZM202.1 62.8L196.8 80.9L181.1 70.6ZM181.1 70.6L175.4 88.8L159.0 79.1ZM159.0 79.1L153.0 97.3L136.1 88.2ZM136.1 88.2L129.5 106.3L112.2 97.9ZM112.2 97.9L105.1 115.9L87.4 108.3ZM81.7 128.1L100.3 112.0L104.2 136.3ZM104.2 136.3L122.9 119.1L126.7 144.2ZM126.7 144.2L145.5 126.1L149.3 151.9ZM149.3 151.9L168.0 132.9L171.8 159.3ZM171.8 159.3L190.3 139.5L194.1 166.3ZM194.1 166.3L212.2 145.8L216.0 172.9ZM216.0 172.9L233.6 151.8L237.6 179.0ZM237.6 179.0L254.5 157.4L258.6 184.6ZM258.6 184.6L274.7 162.6L279.0 189.5ZM279.0 189.5L294.1 167.4L298.7 193.7ZM298.7 193.7L312.6 171.6L317.5 197.3Z" fill="#F6F1E4"/><path d="M322 30C268 36 176 70 60 120C150 154 248 186 322 198Z" fill="none" stroke="#1B1E15" stroke-width="4" stroke-linejoin="round"/><path d="M92 66Q122 42 158 56Q130 81 92 66Z" fill="#F6F1E4"/><circle cx="131" cy="60" r="8.5" fill="#1B1B17"/><circle cx="128" cy="57" r="2" fill="#F6F1E4"/><path d="M88 56Q122 28 166 44" fill="none" stroke="#1B1E15" stroke-width="5" stroke-linecap="round"/></svg>';

// The tiger-stripe mark: three tapered stripes. Fills with the current text color.
export const MARK = '<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M0 6c9 0 16 3 22 9-7-3-14-4-22-3.5zM32 12.5c-8.5 0-15 3-21 8.5 7-2.5 14-3.5 21-2.5zM0 20.5c8 0 14 3 19.5 7.5-6-2.5-12.5-3-19.5-2z"/></svg>';

// Attendance as painted mission tallies: a filled mark per session attended, an outlined one per unexcused miss,
// grouped in fives. marks: array of "y" (attended) or "n" (missed).
export function tally(marks, { step = 7, w = 4.4, gap = 4, h = 18 } = {}) {
  if (!marks.length) return "";
  const out = marks.map((m, i) => {
    const x = i * step + Math.floor(i / 5) * gap;
    return m === "y" ? `<rect x="${x.toFixed(1)}" y="0" width="${w}" height="${h}" rx="1.1"/>`
      : `<rect class="miss" x="${(x + 0.7).toFixed(1)}" y=".7" width="${(w - 1.4).toFixed(1)}" height="${h - 1.4}" rx="1" fill="none" stroke="currentColor" stroke-width="1.4"/>`;
  }).join("");
  const n = marks.length, width = ((n - 1) * step + w + Math.floor((n - 1) / 5) * gap).toFixed(1);
  return `<svg class="tally" viewBox="0 0 ${width} ${h}" width="${width}" height="${h}" aria-hidden="true">${out}</svg>`;
}

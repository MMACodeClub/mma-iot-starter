// chart.js — kleines Liniendiagramm als SVG, ohne Bibliothek.
// Ihr dürft es gerne durch Chart.js, D3 & Co. ersetzen. Es zeigt, was ein
// Zeitreihen-Diagramm im Kern macht: Zeit → x, Wert → y, Lücken erkennen.
//
//   lineChart(points, { from, to, bucket, width, format, time })
//   points: [{t, value}] (Rohwerte) oder [{t, avg, min, max, n}] (Zeitfenster)
//   width:  tatsächliche Breite in Pixeln, damit die Beschriftung lesbar bleibt

const SVG = 'http://www.w3.org/2000/svg';
const H = 180, PAD = { top: 14, right: 10, bottom: 24, left: 48 };

function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

export function lineChart(points, { from, to, bucket = null, width = 640, format = (v) => String(v), time = (t) => String(t) }) {
  const W = Math.max(240, Math.round(width));
  const value = (p) => (bucket ? p.avg : p.value);
  const lows = points.map((p) => (bucket ? p.min : p.value));
  const highs = points.map((p) => (bucket ? p.max : p.value));
  let min = Math.min(...lows), max = Math.max(...highs);
  if (min === max) { min -= 1; max += 1; }
  const pad = (max - min) * 0.08;
  min -= pad; max += pad;

  const x = (t) => PAD.left + ((t - from) / (to - from)) * (W - PAD.left - PAD.right);
  const y = (v) => PAD.top + (1 - (v - min) / (max - min)) * (H - PAD.top - PAD.bottom);

  // Lücke: Liegen zwei Punkte weit auseinander, war das Gerät offline. Dann keine Linie ziehen.
  const gap = bucket ? bucket * 3000 : 60_000;
  const segments = [];
  for (const point of points) {
    const last = segments.at(-1);
    if (!last || point.t - last.at(-1).t > gap) segments.push([point]);
    else last.push(point);
  }

  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img' });
  root.append(svg('line', { x1: PAD.left, x2: W - PAD.right, y1: H - PAD.bottom, y2: H - PAD.bottom, class: 'chart__axis' }));

  const label = (text, attrs) => { const node = svg('text', attrs); node.textContent = text; root.append(node); };
  label(format(max - pad), { x: PAD.left - 6, y: PAD.top + 4, 'text-anchor': 'end', class: 'chart__label' });
  label(format(min + pad), { x: PAD.left - 6, y: H - PAD.bottom, 'text-anchor': 'end', class: 'chart__label' });
  label(time(from), { x: PAD.left, y: H - 6, class: 'chart__label' });
  label(time(to), { x: W - PAD.right, y: H - 6, 'text-anchor': 'end', class: 'chart__label' });

  for (const segment of segments) {
    if (bucket) {
      // Band von min bis max: zeigt, wie stark die Werte im Zeitfenster streuen.
      const top = segment.map((p) => `${x(p.t)},${y(p.max)}`);
      const bottom = segment.slice().reverse().map((p) => `${x(p.t)},${y(p.min)}`);
      root.append(svg('polygon', { points: [...top, ...bottom].join(' '), class: 'chart__band' }));
    }
    const line = segment.map((p) => `${x(p.t)},${y(value(p))}`).join(' ');
    root.append(svg(segment.length === 1 ? 'circle' : 'polyline', segment.length === 1
      ? { cx: x(segment[0].t), cy: y(value(segment[0])), r: 2.5, class: 'chart__dot' }
      : { points: line, class: 'chart__line' }));
  }
  const lastPoint = points.at(-1);
  root.append(svg('circle', { cx: x(lastPoint.t), cy: y(value(lastPoint)), r: 4, class: 'chart__dot' }));

  // Hover: nächsten Punkt anzeigen.
  const cursor = svg('line', { y1: PAD.top, y2: H - PAD.bottom, class: 'chart__cursor', visibility: 'hidden' });
  const tip = svg('text', { y: PAD.top + 4, class: 'chart__tip', visibility: 'hidden' });
  root.append(cursor, tip);
  root.addEventListener('pointermove', (event) => {
    const box = root.getBoundingClientRect();
    const t = from + ((event.clientX - box.left) / box.width * W - PAD.left) / (W - PAD.left - PAD.right) * (to - from);
    const nearest = points.reduce((best, p) => (Math.abs(p.t - t) < Math.abs(best.t - t) ? p : best));
    const px = x(nearest.t);
    cursor.setAttribute('x1', px); cursor.setAttribute('x2', px);
    tip.setAttribute('x', px + (px > W / 2 ? -6 : 6));
    tip.setAttribute('text-anchor', px > W / 2 ? 'end' : 'start');
    tip.textContent = `${format(value(nearest))} · ${time(nearest.t)}${bucket ? ` · ${nearest.n} Werte` : ''}`;
    cursor.setAttribute('visibility', 'visible'); tip.setAttribute('visibility', 'visible');
  });
  root.addEventListener('pointerleave', () => {
    cursor.setAttribute('visibility', 'hidden'); tip.setAttribute('visibility', 'hidden');
  });
  return root;
}

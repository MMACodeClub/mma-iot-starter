import { lineChart } from './chart.js';

const id = new URLSearchParams(location.search).get('device');
const status = document.querySelector('[role=status]');
const charts = document.querySelector('#charts');
const title = document.querySelector('h1');

async function refresh() {
  if (document.hidden) return;
  try {
    const response = await fetch('api/demo.php?device=' + encodeURIComponent(id), { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error();
    const { name, readings } = await response.json();
    title.textContent = name;
    charts.replaceChildren();
    for (const [metric, points] of Object.entries(readings.series)) {
      const card = document.createElement('figure');
      card.className = 'chart-card';
      card.textContent = metric + ' · ' + points.at(-1).avg.toFixed(2);
      charts.append(card);
      card.append(lineChart(points, {
        from: readings.from, to: readings.to, bucket: readings.bucket, width: card.clientWidth - 24,
        format: n => n.toFixed(2), time: t => new Date(t).toLocaleTimeString('de-CH'),
      }));
    }
    status.textContent = charts.childElementCount ? 'Aktualisiert alle 10 Sekunden.' : 'Noch keine Messwerte.';
  } catch {
    title.textContent = 'Messwerte';
    charts.replaceChildren();
    status.textContent = 'Demo nicht verfügbar.';
  }
}
refresh();
setInterval(refresh, 10000);

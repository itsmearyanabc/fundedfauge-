import {useEffect, useRef} from 'preact/hooks';
import {Chart, LineController, BarController, DoughnutController, LineElement, BarElement, ArcElement, PointElement,
 CategoryScale, LinearScale, Filler, Tooltip, Legend} from 'chart.js';

Chart.register(LineController, BarController, DoughnutController, LineElement, BarElement, ArcElement, PointElement, CategoryScale, LinearScale, Filler, Tooltip, Legend);
Chart.defaults.color = '#C9C3B0';
Chart.defaults.font.family = "'DM Sans', system-ui, sans-serif";
Chart.defaults.borderColor = '#3A3D30';

export const palette = ['#22E58B', '#C9C3B0', '#E0B84C', '#F1EAD6', '#FF5A5A', '#8F8A78', '#4FA97A', '#B8963A', '#5C6150', '#c8e68c'];
const tooltip = {backgroundColor: '#1C1F16', borderColor: '#3A3D30', borderWidth: 1, padding: 12, titleColor: '#F1EAD6', bodyColor: '#c4d6ca', cornerRadius: 10, displayColors: true, boxPadding: 4};
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function useChart(config, deps) {
 const canvas = useRef();
 const chart = useRef();
 useEffect(() => {
  if (!chart.current) {
   chart.current = new Chart(canvas.current, config());
  } else {
   const next = config();
   chart.current.data = next.data;
   chart.current.options = next.options;
   chart.current.update();
  }
 }, deps);
 useEffect(() => () => chart.current?.destroy(), []);
 return canvas;
}

const gradient = (context, color) => {
 const {ctx, chartArea} = context.chart;
 if (!chartArea) return color + '33';
 const g = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
 g.addColorStop(0, color + '55');
 g.addColorStop(1, color + '00');
 return g;
};

// series: [{label, data:number[], color}]
export function LineChart({labels, series, height = 260, stacked}) {
 const ref = useChart(() => ({
  type: 'line',
  data: {labels, datasets: series.map((s, i) => ({label: s.label, data: s.data, borderColor: s.color || palette[i], backgroundColor: c => gradient(c, s.color || palette[i]),
   fill: true, tension: .35, pointRadius: 0, pointHoverRadius: 5, borderWidth: 2.2}))},
  options: {responsive: true, maintainAspectRatio: false, animation: reduced ? false : {duration: 700}, interaction: {mode: 'index', intersect: false},
   plugins: {legend: {display: series.length > 1, labels: {boxWidth: 10, boxHeight: 10, usePointStyle: true}}, tooltip},
   scales: {x: {grid: {display: false}, ticks: {maxTicksLimit: 8}}, y: {beginAtZero: true, stacked, ticks: {precision: 0}, grid: {color: '#ffffff0a'}}}}
 }), [JSON.stringify(labels), JSON.stringify(series)]);
 return <div class="chart-box" style={{height}}><canvas ref={ref} role="img" aria-label={series.map(s => s.label).join(', ') + ' over time'} /></div>;
}

export function BarChart({labels, series, height = 260, horizontal, stacked}) {
 const ref = useChart(() => ({
  type: 'bar',
  data: {labels, datasets: series.map((s, i) => ({label: s.label, data: s.data, backgroundColor: s.color || palette[i], borderRadius: 7, maxBarThickness: 34}))},
  options: {indexAxis: horizontal ? 'y' : 'x', responsive: true, maintainAspectRatio: false, animation: reduced ? false : {duration: 700},
   plugins: {legend: {display: series.length > 1, labels: {boxWidth: 10, boxHeight: 10, usePointStyle: true}}, tooltip},
   scales: {x: {stacked, grid: {display: !horizontal ? false : true, color: '#ffffff0a'}, beginAtZero: true, ticks: {precision: 0}},
    y: {stacked, grid: {display: horizontal ? false : true, color: '#ffffff0a'}, beginAtZero: true, ticks: {precision: 0}}}}
 }), [JSON.stringify(labels), JSON.stringify(series), horizontal]);
 return <div class="chart-box" style={{height}}><canvas ref={ref} role="img" aria-label={series.map(s => s.label).join(', ')} /></div>;
}

export function DonutChart({labels, data, height = 220}) {
 const ref = useChart(() => ({
  type: 'doughnut',
  data: {labels, datasets: [{data, backgroundColor: palette, borderColor: '#1C1F16', borderWidth: 3, hoverOffset: 6}]},
  options: {responsive: true, maintainAspectRatio: false, cutout: '68%', animation: reduced ? false : {duration: 700}, plugins: {legend: {display: false}, tooltip}}
 }), [JSON.stringify(labels), JSON.stringify(data)]);
 return (
  <>
   <div class="chart-box" style={{height}}><canvas ref={ref} role="img" aria-label="Share by category" /></div>
   <div class="chart-legend">{labels.map((l, i) => <span key={l}><i style={{background: palette[i % palette.length]}} />{l} · {data[i]}</span>)}</div>
  </>
 );
}

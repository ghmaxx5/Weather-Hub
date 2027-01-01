// Weather data, solar geometry and the plain-language advice built on top of it.
import { clamp, mix, sstep } from './sky.js';

// name, native name, lat, lon, relief (0 flat - 1 peaks), coastal
const C = (n, nat, lat, lon, relief = .28, sea = 0, cc = 'India') => ({ name: n, native: nat, lat, lon, relief, sea, country: cc });
export const INDIA = [
  C('Mumbai', 'मुंबई', 19.07, 72.88, .3, 1), C('Delhi', 'दिल्ली', 28.61, 77.21, .12), C('Bengaluru', 'ಬೆಂಗಳೂರು', 12.97, 77.59, .25), C('Kolkata', 'কলকাতা', 22.57, 88.36, .08), C('Chennai', 'சென்னை', 13.08, 80.27, .1, 1), C('Hyderabad', 'హైదరాబాద్', 17.38, 78.49, .28),
  C('Pune', 'पुणे', 18.52, 73.86, .45), C('Ahmedabad', 'અમદાવાદ', 23.02, 72.57, .1), C('Jaipur', 'जयपुर', 26.91, 75.79, .35), C('Lucknow', 'लखनऊ', 26.85, 80.95, .08), C('Kochi', 'കൊച്ചി', 9.93, 76.27, .3, 1), C('Shimla', 'शिमला', 31.10, 77.17, .9),
  C('Srinagar', 'سرینگر', 34.08, 74.80, .95), C('Leh', 'ལེ', 34.16, 77.58, 1), C('Guwahati', 'গুৱাহাটী', 26.14, 91.74, .4), C('Panaji', 'पणजी', 15.49, 73.83, .3, 1), C('Gangtok', 'गान्तोक', 27.33, 88.61, 1), C('Varanasi', 'वाराणसी', 25.32, 82.97, .08),
  C('Amritsar', 'ਅੰਮ੍ਰਿਤਸਰ', 31.63, 74.87, .08), C('Bhopal', 'भोपाल', 23.26, 77.41, .25), C('Bhubaneswar', 'ଭୁବନେଶ୍ୱର', 20.30, 85.82, .15), C('Visakhapatnam', 'విశాఖపట్నం', 17.69, 83.22, .45, 1), C('Cherrapunji', 'সোহরা', 25.27, 91.73, .7), C('Gulmarg', 'گلمرگ', 34.05, 74.38, 1),
  C('Manali', 'मनाली', 32.24, 77.19, 1), C('Munnar', 'മൂന്നാർ', 10.09, 77.06, .75), C('Darjeeling', 'दार्जीलिङ', 27.04, 88.26, .95), C('Nagpur', 'नागपूर', 21.15, 79.09, .15), C('Patna', 'पटना', 25.59, 85.14, .06), C('Port Blair', '', 11.62, 92.73, .3, 1),
];
const W = (n, cc, lat, lon, r, s) => C(n, '', lat, lon, r, s, cc);
export const WORLD = [
  W('London', 'United Kingdom', 51.51, -.13, .12), W('Bergen', 'Norway', 60.39, 5.32, .7, 1), W('Tromsø', 'Norway', 69.65, 18.96, .85, 1), W('Reykjavík', 'Iceland', 64.15, -21.94, .6, 1), W('Edinburgh', 'United Kingdom', 55.95, -3.19, .4, 1), W('Zermatt', 'Switzerland', 46.02, 7.75, 1), W('Lisbon', 'Portugal', 38.72, -9.14, .3, 1), W('Istanbul', 'Türkiye', 41.01, 28.98, .28, 1),
  W('Dubai', 'UAE', 25.2, 55.27, .1, 1), W('Makkah', 'Saudi Arabia', 21.42, 39.83, .55), W('Cairo', 'Egypt', 30.04, 31.24, .12), W('Nairobi', 'Kenya', -1.29, 36.82, .4), W('Kampala', 'Uganda', .35, 32.58, .3), W('Kinshasa', 'DR Congo', -4.32, 15.31, .2), W('Lagos', 'Nigeria', 6.52, 3.38, .08, 1), W('Cape Town', 'South Africa', -33.92, 18.42, .7, 1),
  W('Singapore', 'Singapore', 1.35, 103.82, .12, 1), W('Jakarta', 'Indonesia', -6.21, 106.85, .25, 1), W('Bogor', 'Indonesia', -6.6, 106.8, .6), W('Kuala Lumpur', 'Malaysia', 3.14, 101.69, .35), W('Bangkok', 'Thailand', 13.76, 100.5, .06), W('Manila', 'Philippines', 14.6, 120.98, .25, 1), W('Hong Kong', 'China', 22.32, 114.17, .5, 1), W('Tokyo', 'Japan', 35.68, 139.69, .3, 1), W('Sapporo', 'Japan', 43.06, 141.35, .6), W('Aomori', 'Japan', 40.82, 140.75, .6, 1),
  W('Sydney', 'Australia', -33.87, 151.21, .22, 1), W('Darwin', 'Australia', -12.46, 130.84, .06, 1), W('Queenstown', 'New Zealand', -45.03, 168.66, .95), W('Hilo', 'United States', 19.71, -155.09, .6, 1), W('San Francisco', 'United States', 37.77, -122.42, .4, 1), W('Seattle', 'United States', 47.61, -122.33, .6, 1), W('New York', 'United States', 40.71, -74.01, .12, 1), W('Anchorage', 'United States', 61.22, -149.9, .9, 1),
  W('Quebec City', 'Canada', 46.81, -71.21, .35), W('Quibdó', 'Colombia', 5.69, -76.66, .5), W('Manaus', 'Brazil', -3.12, -60.02, .06), W('Ushuaia', 'Argentina', -54.8, -68.3, .95, 1), W('Novosibirsk', 'Russia', 55.03, 82.92, .1), W('Yakutsk', 'Russia', 62.03, 129.73, .2),
];

const KEY = 'wh3:'; const store = { get(k) { try { return JSON.parse(localStorage.getItem(KEY + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { } } };
export { store };
const H = ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'precipitation_probability', 'precipitation', 'snowfall', 'weather_code', 'cloud_cover', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'uv_index', 'visibility', 'pressure_msl'];
const SHORT = ['temp', 'feels', 'hum', 'prob', 'mm', 'snow', 'code', 'cloud', 'wind', 'dir', 'gust', 'uv', 'vis', 'hpa'];
async function getJSON(u, ms = 12000) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); } }
export const placeId = p => p.lat.toFixed(2) + ',' + p.lon.toFixed(2);

function shape(f, a, place) {
  const h = f.hourly, rows = h.time.map((t, i) => { const o = { t }; SHORT.forEach((s, k) => o[s] = h[H[k]]?.[i] ?? (s === 'vis' ? 20000 : s === 'hpa' ? 1012 : 0)); return o; });
  const pm = {}; a?.hourly?.time.forEach((t, i) => pm[t] = [a.hourly.pm2_5[i], a.hourly.pm10[i]]); for (const r of rows) { const p = pm[r.t]; if (p) { r.pm25 = p[0]; r.pm10 = p[1]; } }
  const d = f.daily, days = d.time.map((t, i) => ({ t, code: d.weather_code[i], max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], mm: d.precipitation_sum[i] ?? 0, prob: d.precipitation_probability_max[i] ?? 0, rise: d.sunrise[i], set: d.sunset[i] }));
  const relief = place.relief ?? clamp(.1 + (f.elevation || 0) / 2200, .1, 1);
  return { place: { ...place, relief }, off: f.utc_offset_seconds || 0, rows, days, at: Date.now(), elev: f.elevation || 0 };
}
export async function load(place) {
  if (DEMO) return sample(place);
  const q = `latitude=${place.lat}&longitude=${place.lon}&timeformat=unixtime&timezone=auto`;
  const [f, a] = await Promise.all([
    getJSON(`https://api.open-meteo.com/v1/forecast?${q}&forecast_days=8&hourly=${H.join()}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunrise,sunset`),
    getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&past_days=1&forecast_days=5&hourly=pm2_5,pm10`).catch(() => null)]);
  const w = shape(f, a, place); if (a) w.aqi = indiaAQI(a.hourly); store.set('w:' + placeId(place), w); return w;
}
export const cached = p => DEMO ? null : store.get('w:' + placeId(p));
export async function search(q) {
  if (DEMO) { const s = q.toLowerCase(); return [...INDIA, ...WORLD].filter(p => p.name.toLowerCase().includes(s)).slice(0, 8); }
  const r = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&language=en&format=json`);
  const known = [...INDIA, ...WORLD];
  return (r.results || []).map(x => { const k = known.find(p => p.name === x.name && Math.abs(p.lat - x.latitude) < .3); return k || { name: x.name, native: '', region: x.admin1, country: x.country || '', lat: x.latitude, lon: x.longitude, cc: x.country_code }; })
    .sort((a, b) => (b.country === 'India') - (a.country === 'India')).slice(0, 8);
}
export function nearest(lat, lon) { let b, d = 1e9; for (const p of [...INDIA, ...WORLD]) { const k = Math.hypot(p.lat - lat, (p.lon - lon) * Math.cos(lat * .0175)) * 111; if (k < d) { d = k; b = p; } } return d < 60 ? { ...b, lat, lon, name: d < 12 ? b.name : 'Near ' + b.name } : { name: 'My location', native: '', lat, lon, country: '' }; }

// Where on Earth is it raining, storming, snowing... this minute?
export async function elsewhere() {
  const all = [...INDIA, ...WORLD]; let cur;
  if (DEMO) cur = all.map(p => { const w = sample(p), r = w.rows[hourIndex(w, Date.now() / 1000)]; return { code: r.code, t: r.temp, day: sun(p, Date.now()).elev > 0 }; });
  else { const r = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${all.map(p => p.lat).join()}&longitude=${all.map(p => p.lon).join()}&current=temperature_2m,weather_code,is_day&timeformat=unixtime`); cur = (Array.isArray(r) ? r : [r]).map(x => ({ code: x.current.weather_code, t: x.current.temperature_2m, day: x.current.is_day })); }
  const pick = f => all.map((p, i) => ({ p, ...cur[i] })).filter(x => f(x.code, x)).slice(0, 5);
  return [['Thunderstorm', 'storm', pick(c => c >= 95)], ['Rain', 'rain', pick(c => (c >= 51 && c <= 67) || (c >= 80 && c <= 82))], ['Snow', 'snow', pick(c => (c >= 71 && c <= 77) || c === 85 || c === 86)], ['Fog', 'fog', pick(c => c === 45 || c === 48)], ['Clear night', 'night', pick((c, x) => c <= 1 && !x.day)]];
}

// ---- sky geometry ----
const D = Math.PI / 180;
export function sun(p, ms) {
  const d = ms / 864e5 + 2440587.5 - 2451545, g = (357.529 + .98560028 * d) * D, L = (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * D, e = 23.439 * D;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L)), gm = (18.697374558 + 24.06570982441908 * d) * 15 * D; let ha = (gm + p.lon * D - ra) % (2 * Math.PI); if (ha > Math.PI) ha -= 2 * Math.PI; if (ha < -Math.PI) ha += 2 * Math.PI;
  const elev = Math.asin(Math.sin(p.lat * D) * Math.sin(dec) + Math.cos(p.lat * D) * Math.cos(dec) * Math.cos(ha)) / D, phase = ((ms / 864e5 - 10962.76) / 29.530588) % 1;
  let hm = ha - phase * 2 * Math.PI; hm = Math.atan2(Math.sin(hm), Math.cos(hm)); return { elev, ha: ha / D, phase: (phase + 1) % 1, mElev: Math.asin(Math.cos(p.lat * D) * Math.cos(hm)) / D, mHa: hm / D };
}
export const hourIndex = (w, t) => clamp(Math.floor((t - w.rows[0].t) / 3600), 0, w.rows.length - 1);
export function at(w, t) { // smooth values at any moment
  const x = clamp((t - w.rows[0].t) / 3600, 0, w.rows.length - 1.001), i = Math.floor(x), f = x - i, a = w.rows[i], b = w.rows[i + 1], o = { t }; for (const k of SHORT) o[k] = mix(a[k], b[k], f); o.code = (f < .5 ? a : b).code; o.pm25 = a.pm25 ?? null;
  const dd = ((b.dir - a.dir + 540) % 360) - 180; o.dir = (a.dir + dd * f + 360) % 360; return o;
}
export const kind = c => c >= 95 ? 'storm' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : (c >= 51 && c <= 67) || (c >= 80 && c <= 82) ? 'rain' : c === 45 || c === 48 ? 'fog' : c >= 3 ? 'cloud' : c === 2 ? 'part' : 'clear';
export const WORDS = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Freezing fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light showers', 81: 'Showers', 82: 'Violent showers', 85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Severe thunderstorm with hail' };

export function skyFor(w, r) { // weather numbers -> what the renderer draws
  const s = sun(w.place, r.t * 1000), k = kind(r.code), wet = k === 'rain' || k === 'storm', mm = wet ? Math.max(r.mm, .15) : 0; const wx = -Math.sin(r.dir * D), ws = clamp(r.wind / 55);
  const base = { 51: .1, 53: .18, 55: .3, 61: .25, 63: .5, 65: .85, 80: .3, 81: .55, 82: 1, 95: .7, 96: .85, 99: 1 }[r.code] ?? .3;
  const rain = wet ? clamp(mix(base, Math.pow(mm / 9, .55), .45), .08, 1) : 0, storm = k === 'storm' ? 1 : wet ? rain * .5 : 0;
  const snow = k === 'snow' ? clamp({ 71: .35, 73: .6, 75: 1, 77: .3, 85: .55, 86: .95 }[r.code] ?? .5) : 0, fog = k === 'fog' ? .95 : clamp((6000 - r.vis) / 9000) * .7 + rain * .15;
  const y = e => e <= 0 ? e / 90 : Math.pow(e / 90, .7) * .84, X = h => clamp(.8 + h / 90 * .16, .62, .94);
  return { elev: s.elev, sunX: X(s.ha), sunY: y(s.elev), moonX: X(s.mHa), moonY: y(s.mElev), moon: s.mElev > 0 ? 1 : 0, phase: s.phase, cloud: wet || snow ? Math.max(.985, r.cloud / 100) : clamp(r.cloud / 100 * .92 + .06), rain, snow, fog, storm, wind: (wx >= 0 ? 1 : -1) * Math.max(.04, ws * (.35 + .65 * Math.abs(wx))), haze: clamp(((r.pm25 ?? 20) - 35) / 180) };
}

// ---- words ----
const P2 = n => String(n).padStart(2, '0');
export const local = (w, t) => new Date((t + w.off) * 1000);
export function clock(w, t, mins) { const d = local(w, t), h = d.getUTCHours(), m = d.getUTCMinutes(); return `${h % 12 || 12}${mins ? ':' + P2(m) : ''} ${h < 12 ? 'am' : 'pm'}`; }
export const dayKey = (w, t) => Math.floor((t + w.off) / 86400);
export function dayName(w, t, now = Date.now() / 1000) { const k = dayKey(w, t) - dayKey(w, now); return k === 0 ? 'Today' : k === 1 ? 'Tomorrow' : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][local(w, t).getUTCDay()]; }
const isWet = r => ['rain', 'storm'].includes(kind(r.code)) && (r.prob >= 35 || r.mm >= .2);
const soon = (w, t, now) => { const k = dayKey(w, t) - dayKey(w, now), hr = local(w, t).getUTCHours(), h = hr === 0 ? 'midnight' : hr === 12 ? 'noon' : clock(w, t); return k > 0 && hr !== 0 ? `${h} tomorrow` : h; };
export function headline(w, now) {
  const i = hourIndex(w, now), next = w.rows.slice(i, i + 19), r = next[0], k = kind(r.code);
  if (k === 'storm' || k === 'rain') { const e = next.findIndex(x => !isWet(x) && !['rain', 'storm'].includes(kind(x.code))); const a = k === 'storm' ? 'Thunderstorm overhead. ' : 'Raining now. '; return a + (e < 0 ? 'It stays wet through tonight.' : `It should ease by ${soon(w, next[e].t, now)}.`); }
  if (k === 'snow') { const e = next.findIndex(x => kind(x.code) !== 'snow'); return e < 0 ? 'Snowing, and it keeps going.' : `Snowing until about ${soon(w, next[e].t, now)}.`; }
  const s = next.findIndex(x => kind(x.code) === 'storm'), n = next.findIndex(isWet);
  if (s > 0 && s < 12) return `Storm due around ${soon(w, next[s].t, now)}. Be home before it.`; if (n > 0) return `Dry until ${soon(w, next[n].t, now)}, then rain. ${n <= 3 ? 'Take an umbrella.' : ''}`.trim();
  if (k === 'fog') { const e = next.findIndex(x => kind(x.code) !== 'fog'); return e < 0 ? 'Thick fog all day. Drive slowly.' : `Fog lifts around ${soon(w, next[e].t, now)}. Drive slowly.`; }
  const hot = next.reduce((a, b) => b.feels > a.feels ? b : a); if (hot.feels >= 40) return `Feels like ${Math.round(hot.feels)}° at ${soon(w, hot.t, now)}. Stay out of that sun.`;
  if ((w.aqi?.v || 0) > 200) return 'The air is bad today. Wear a mask outside.'; if (r.feels < 5) return 'Properly cold. Layer up.'; if (sun(w.place, now * 1000).elev < -2) return r.cloud < 30 ? 'A dry, clear night.' : 'A dry night ahead.'; return 'Dry all day. Good time to be outside.';
}

// ---- best time to... ----
export function plans(w, now) {
  const i = hourIndex(w, now), hrs = w.rows.slice(i, i + 24), info = hrs.map(r => ({ r, el: sun(w.place, (r.t + 1800) * 1000).elev, wet: isWet(r) || r.prob > 45 })), moon = sun(w.place, now * 1000).phase, lit = (1 - Math.cos(moon * 2 * Math.PI)) / 2;
  const band = (x, a, b, c, d) => sstep(a, b, x) * (1 - sstep(c, d, x));
  const defs = [
    ['Dry clothes outside', 'They will not dry outside today.', (h) => h.wet || h.el < 5 ? 0 : clamp(.3 + sstep(85, 45, h.r.hum) * .0 + (1 - sstep(50, 88, h.r.hum)) * .55 + sstep(3, 15, h.r.wind) * .25 + sstep(18, 32, h.r.temp) * .15)],
    ['Ride a two-wheeler', 'Better to take a cab today.', h => h.wet ? 0 : clamp((1 - sstep(30, 55, h.r.gust)) * (1 - sstep(38, 46, h.r.feels)) * sstep(300, 1500, h.r.vis) * (h.el > -4 ? 1 : .55))],
    ['Go for a run', 'Run indoors today.', h => h.wet || (w.aqi?.v || 0) > 300 ? 0 : clamp(band(h.r.feels, 2, 12, 27, 36) * (1 - sstep(5, 9, h.r.uv)) * (h.el > -6 ? 1 : .5) * ((w.aqi?.v || 0) > 200 ? .65 : 1))],
    ['Chai by the window', 'Any hour works. No rain to watch.', h => !['rain', 'storm', 'snow'].includes(kind(h.r.code)) || h.el < -25 ? 0 : clamp(.62 + h.r.mm * .08)],
    ['Look at the stars', 'Clouds cover the stars tonight.', h => h.wet || h.el > -12 ? 0 : clamp((1 - sstep(20, 65, h.r.cloud)) * (1 - lit * .35))],
  ];
  return defs.map(([name, no, f]) => { const sc = info.map(f); let best = null; for (let a = 0; a < 24; a++) { if (sc[a] < .55) continue; let b = a, sum = 0; while (b < 24 && sc[b] >= .55) sum += sc[b++]; const val = sum / (b - a) * Math.min(b - a, 5); if (!best || val > best.val) best = { a, b, val }; a = b; }
    return { name, hours: sc.map((s, k) => ({ s, t: hrs[k].t })), best, text: best ? (best.b - best.a >= 23 ? 'Any time' : best.a === 0 ? `Now until ${soon(w, hrs[best.b]?.t ?? hrs[23].t + 3600, now)}` : `${soon(w, hrs[best.a].t, now).replace(' tomorrow', '')} to ${soon(w, hrs[best.b]?.t ?? hrs[23].t + 3600, now)}`) : no, go: best ? hrs[best.a].t + 1800 : null }; });
}
// India's National AQI, sub-indices for PM2.5 and PM10 on 24 h means.
function indiaAQI(h) { const now = Date.now() / 1000, rows = h.time.map((t, i) => [t, h.pm2_5[i], h.pm10[i]]).filter(r => r[0] <= now && r[0] > now - 86400 && r[1] != null); if (!rows.length) return null; const avg = k => rows.reduce((a, r) => a + (r[k] || 0), 0) / rows.length; return aqiFrom(avg(1), avg(2)); }
function aqiFrom(p25, p10) { const I = [0, 50, 100, 200, 300, 400, 500], f = (x, B) => { for (let i = 1; i < 7; i++) if (x <= B[i]) return I[i - 1] + (x - B[i - 1]) / (B[i] - B[i - 1]) * (I[i] - I[i - 1]); return 500; }; const v = Math.round(Math.max(f(p25, [0, 30, 60, 90, 120, 250, 380]), f(p10, [0, 50, 100, 250, 350, 430, 510]))); return { v, p25: Math.round(p25), p10: Math.round(p10), word: ['Good', 'Satisfactory', 'Moderate', 'Poor', 'Very poor', 'Severe'][[50, 100, 200, 300, 400].filter(b => v > b).length] }; }

// ---- marked sample weather, only for ?demo and the preview build ----
export const DEMO = globalThis.WH_DEMO || new URLSearchParams(location.search).has('demo');
function sample(place) {
  const nm = place.name, K = { Mumbai: 'monsoon', Kolkata: 'storm', Cherrapunji: 'monsoon', Kochi: 'monsoon', Gulmarg: 'snow', Srinagar: 'snow', Manali: 'snow', Shimla: 'cold', Leh: 'cold', Delhi: 'fog', Amritsar: 'fog', Jaipur: 'clear', Singapore: 'storm', Kampala: 'storm', Bogor: 'storm', Bergen: 'monsoon', Hilo: 'monsoon', Tromsø: 'snow', Sapporo: 'snow', Zermatt: 'snow', Lucknow: 'fog', 'San Francisco': 'fog', Chennai: 'part', Kuala: 'storm' }[nm] || ['part', 'clear', 'monsoon'][Math.floor(Math.abs(place.lat * 7)) % 3];
  const off = place.country === 'India' ? 19800 : Math.round(place.lon / 15) * 3600, now = Date.now() / 1000, d0 = Math.floor((now + off) / 86400) * 86400 - off, rows = [], days = []; const rnd = n => { const x = Math.sin(n * 91.7 + place.lat * 13) * 43758.5; return x - Math.floor(x); };
  const B = { monsoon: [27, 4, 82], storm: [29, 6, 74], snow: [-4, 5, 84], cold: [7, 8, 45], fog: [13, 9, 82], clear: [26, 12, 32], part: [28, 6, 62] }[K];
  for (let i = 0; i < 192; i++) { const t = d0 + i * 3600, h = i % 24, day = Math.floor(i / 24), dv = (rnd(day) - .5) * 3, warm = Math.cos((h - 15) / 24 * 2 * Math.PI), temp = B[0] + dv + warm * B[1] / 2; let code = 1, mm = 0, cloud = 20, prob = 5, wind = 8 + 6 * rnd(i) + warm * 3, vis = 18000;
    if (K === 'monsoon') { const a = Math.sin(i * .42 + day) + Math.sin(i * .17); cloud = 88; if (a > .15) { mm = .6 + a * 4.5; code = mm > 6 ? 65 : mm > 2.5 ? 63 : 61; prob = 80; cloud = 98; } else { code = a > -.9 ? 3 : 2; cloud = a > -.9 ? 84 : 52; prob = 30; } wind = 18 + 9 * rnd(i); }
    if (K === 'storm') { cloud = h < 12 ? 42 : 70; code = h < 12 ? 2 : 3; if (h >= 16 && h <= 21) { code = h < 17 || h > 20 ? 63 : 95; mm = 7; prob = 85; cloud = 100; wind = 34; } }
    if (K === 'snow') { const a = Math.sin(i * .2 + 1); cloud = a > -.3 ? 95 : 35; if (a > -.1) { code = a > .7 ? 75 : a > .3 ? 73 : 71; mm = 1; prob = 80; } else code = a > -.3 ? 3 : 1; wind = 11; }
    if (K === 'fog') { cloud = 12; if (h < 10 || h > 22) { code = 45; vis = 180; cloud = 60; } } if (K === 'part') { code = 2; cloud = 38 + 18 * Math.sin(i * .5); } if (K === 'clear') cloud = 6 + 12 * rnd(i); if (K === 'cold') cloud = 22;
    const el = sun(place, t * 1000).elev; rows.push({ t, temp, feels: temp + (B[2] > 70 && temp > 24 ? 4 : temp < 8 ? -4 : 0), hum: clamp(B[2] - warm * 12, 10, 99), prob, mm, snow: 0, code, cloud, wind, hpa: K === 'storm' ? 1003 : K === 'monsoon' ? 1006 : 1015, dir: 235 + 20 * Math.sin(i * .2), gust: wind * 1.5, uv: Math.max(0, Math.sin(el * D)) * 10 * (1 - cloud / 160), vis, pm25: K === 'fog' ? 170 : 32 }); }
  for (let d = 0; d < 8; d++) { const r = rows.slice(d * 24, d * 24 + 24), T = r.map(x => x.temp); let rise = d0 + d * 86400 + 21600, set = rise + 43200; for (let m = 0; m < 1440; m += 2) { const t = d0 + d * 86400 + m * 60, a = sun(place, t * 1000).elev, b = sun(place, (t + 120) * 1000).elev; if (a < -.8 && b >= -.8) rise = t; if (a >= -.8 && b < -.8) set = t; } days.push({ t: d0 + d * 86400, code: Math.max(...r.map(x => x.code)), max: Math.max(...T), min: Math.min(...T), mm: r.reduce((a, x) => a + x.mm, 0), prob: Math.max(...r.map(x => x.prob)), rise, set }); }
  return { place: { relief: .3, ...place }, off, rows, days, at: Date.now(), elev: 0, aqi: K === 'fog' ? aqiFrom(150, 260) : aqiFrom(34, 78), demo: 1 };
}

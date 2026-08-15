// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: orange; icon-glyph: map-signs;
//
// ─────────────────────────────────────────────────────────────
//  Trip Widget Kit — Scriptable widget
//  https://github.com/fsitao/trip-widget-kit
//
//  Shows, at a glance: what you are doing now, what came before,
//  what is next, and the weather where you actually are today.
//
//  All trip content lives in trip.json. Nothing here is trip-specific.
//  MIT License.
// ─────────────────────────────────────────────────────────────

// ═══════════════════════ CONFIG ═══════════════════════
const CONFIG = {
  // Where to read the trip from. Pick ONE:
  //   1. A raw URL (GitHub raw, Gist, Pages, iCloud public link…)
  //   2. "" and put trip.json next to this script in Scriptable's iCloud folder
  tripUrl: "",
  tripFile: "trip.json",

  // Optional: override via widget parameter, e.g. paste a URL in the
  // widget's "Parameter" field on the home screen.

  // Minutes between refreshes (iOS decides the real cadence; this is a hint)
  refreshMinutes: 15,

  // Show a "now" line even when nothing is scheduled (gap between items)
  showGaps: true,

  // Theme
  theme: {
    bg:        "#0E1116",
    card:      "#161B22",
    text:      "#F2F4F7",
    dim:       "#8B949E",
    faint:     "#5A6472",
    accent:    "#FF8A3D",
    now:       "#FF8A3D",
    prev:      "#8B949E",
    next:      "#4FA3FF",
    warn:      "#FF5C5C",
    ok:        "#3FB950"
  }
};

const KIND_ICON = {
  sight: "📍", food: "🍽", transit: "🚃", hotel: "🏨",
  onsen: "♨️", shop: "🛍", rest: "☕️", free: "✨"
};

// WMO weather code → emoji + short label
const WMO = {
  0:["☀️","晴"],1:["🌤","晴时多云"],2:["⛅️","多云"],3:["☁️","阴"],
  45:["🌫","雾"],48:["🌫","雾凇"],
  51:["🌦","毛毛雨"],53:["🌦","小雨"],55:["🌧","雨"],
  56:["🌧","冻雨"],57:["🌧","冻雨"],
  61:["🌦","小雨"],63:["🌧","中雨"],65:["🌧","大雨"],
  66:["🌧","冻雨"],67:["🌧","冻雨"],
  71:["🌨","小雪"],73:["🌨","中雪"],75:["❄️","大雪"],77:["❄️","雪粒"],
  80:["🌦","阵雨"],81:["🌧","阵雨"],82:["⛈","强阵雨"],
  85:["🌨","阵雪"],86:["❄️","阵雪"],
  95:["⛈","雷雨"],96:["⛈","雷暴"],99:["⛈","雷暴"]
};

// ═══════════════════════ TIME HELPERS ═══════════════════════
// All trip times are wall-clock in meta.timezone. Japan has no DST, so
// comparing wall-clock minutes is exact. For DST zones the countdown can
// be off by an hour across a transition — acceptable for a trip widget.

function partsInTZ(date, tz) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false
  });
  const p = {};
  for (const x of fmt.formatToParts(date)) if (x.type !== "literal") p[x.type] = x.value;
  if (p.hour === "24") p.hour = "00";
  return p;
}

function nowInTZ(tz) {
  const p = partsInTZ(new Date(), tz);
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

// minutes since an arbitrary epoch, using wall-clock fields only
function wallMin(dateStr, timeStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [H, M] = (timeStr || "00:00").split(":").map(Number);
  return Date.UTC(y, m - 1, d, H, M) / 60000;
}

function fmtGap(mins) {
  if (mins < 0) mins = 0;
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h < 24) return m ? `${h}h${String(m).padStart(2, "0")}m` : `${h}h`;
  const d = Math.floor(h / 24);
  return `${d}d${h % 24}h`;
}

const WEEK_JA = ["日", "月", "火", "水", "木", "金", "土"];
function weekdayJA(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return WEEK_JA[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

// ═══════════════════════ DATA ═══════════════════════
const fm = FileManager.local();
const CACHE_DIR = (() => {
  const p = fm.joinPath(fm.documentsDirectory(), "trip-widget-cache");
  if (!fm.fileExists(p)) fm.createDirectory(p, true);
  return p;
})();

function cacheGet(name, maxAgeMin) {
  const p = fm.joinPath(CACHE_DIR, name);
  if (!fm.fileExists(p)) return null;
  const ageMin = (Date.now() - fm.modificationDate(p).getTime()) / 60000;
  if (maxAgeMin != null && ageMin > maxAgeMin) return null;
  try { return JSON.parse(fm.readString(p)); } catch (e) { return null; }
}
function cachePut(name, obj) {
  try { fm.writeString(fm.joinPath(CACHE_DIR, name), JSON.stringify(obj)); } catch (e) {}
}

async function loadTrip() {
  const url = (args.widgetParameter || "").trim() || CONFIG.tripUrl;

  if (url) {
    try {
      const data = await new Request(url).loadJSON();
      cachePut("trip.json", data);
      return data;
    } catch (e) {
      const cached = cacheGet("trip.json");
      if (cached) return cached;
      throw new Error("无法加载 trip.json，且没有缓存");
    }
  }

  // Local file living beside the script in Scriptable's iCloud folder
  const icloud = FileManager.iCloud();
  const p = icloud.joinPath(icloud.documentsDirectory(), CONFIG.tripFile);
  if (icloud.fileExists(p)) {
    await icloud.downloadFileFromiCloud(p);
    return JSON.parse(icloud.readString(p));
  }
  const cached = cacheGet("trip.json");
  if (cached) return cached;
  throw new Error(`找不到 ${CONFIG.tripFile}，也没有设置 tripUrl`);
}

async function loadWeather(geo, tz) {
  if (!geo) return null;
  const key = `wx_${geo.lat.toFixed(2)}_${geo.lon.toFixed(2)}.json`;
  const fresh = cacheGet(key, 30);
  if (fresh) return fresh;

  const url = "https://api.open-meteo.com/v1/forecast"
    + `?latitude=${geo.lat}&longitude=${geo.lon}`
    + "&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,uv_index"
    + "&hourly=temperature_2m,precipitation_probability,weather_code"
    + "&daily=temperature_2m_max,temperature_2m_min,uv_index_max"
    + `&timezone=${encodeURIComponent(tz)}&forecast_days=2`;

  try {
    const data = await new Request(url).loadJSON();
    cachePut(key, data);
    return data;
  } catch (e) {
    return cacheGet(key); // stale beats nothing
  }
}

// ═══════════════════════ TIMELINE ═══════════════════════
function buildTimeline(trip, variant) {
  const out = [];
  for (const day of trip.days) {
    for (const it of day.items) {
      const v = it.variant || "both";
      if (variant && v !== "both" && v !== variant) continue;
      out.push({
        ...it,
        day,
        startMin: wallMin(day.date, it.start),
        endMin: wallMin(day.date, it.end || it.start)
      });
    }
  }
  return out.sort((a, b) => a.startMin - b.startMin);
}

function resolveState(trip, timeline, tz) {
  const now = nowInTZ(tz);
  const nowMin = wallMin(now.date, now.time);

  const first = timeline[0], last = timeline[timeline.length - 1];

  if (!first) return { phase: "empty", now, nowMin };
  if (nowMin < first.startMin) {
    return { phase: "before", now, nowMin, next: first, minsTo: first.startMin - nowMin };
  }
  if (nowMin > last.endMin) {
    return { phase: "after", now, nowMin, last };
  }

  let current = null, prev = null, next = null;
  for (let i = 0; i < timeline.length; i++) {
    const t = timeline[i];
    if (nowMin >= t.startMin && nowMin <= t.endMin) { current = t; prev = timeline[i - 1] || null; next = timeline[i + 1] || null; break; }
    if (t.startMin > nowMin) { next = t; prev = timeline[i - 1] || null; break; }
  }
  // In a gap: show the item just finished as "current, ended"
  const inGap = !current;
  if (inGap && prev) current = prev;

  return { phase: "during", now, nowMin, current, prev, next, inGap };
}

function dayFor(trip, dateStr) {
  return trip.days.find(d => d.date === dateStr) || trip.days[0];
}

// ═══════════════════════ RENDER HELPERS ═══════════════════════
const T = CONFIG.theme;
const C = h => new Color(h);

function txt(stack, s, { size = 12, color = T.text, bold = false, limit = 1, op = 1 } = {}) {
  const t = stack.addText(String(s));
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = C(color);
  t.lineLimit = limit;
  t.textOpacity = op;
  return t;
}

function row(parent, gap = 0) {
  const s = parent.addStack();
  s.layoutHorizontally();
  s.centerAlignContent();
  if (gap) s.spacing = gap;
  return s;
}

function col(parent, gap = 0) {
  const s = parent.addStack();
  s.layoutVertically();
  if (gap) s.spacing = gap;
  return s;
}

function weatherSummary(wx) {
  if (!wx || !wx.current) return null;
  const c = wx.current, d = wx.daily;
  const code = WMO[c.weather_code] || ["", ""];
  return {
    emoji: code[0], label: code[1],
    temp: Math.round(c.temperature_2m),
    feels: Math.round(c.apparent_temperature),
    hum: Math.round(c.relative_humidity_2m),
    uv: c.uv_index != null ? Number(c.uv_index).toFixed(1) : null,
    lo: d ? Math.round(d.temperature_2m_min[0]) : null,
    hi: d ? Math.round(d.temperature_2m_max[0]) : null
  };
}

function hourlySlice(wx, tz, count = 5) {
  if (!wx || !wx.hourly) return [];
  const nowIso = (() => { const p = partsInTZ(new Date(), tz); return `${p.year}-${p.month}-${p.day}T${p.hour}:00`; })();
  const idx = wx.hourly.time.findIndex(t => t >= nowIso);
  if (idx < 0) return [];
  const out = [];
  for (let i = idx; i < Math.min(idx + count, wx.hourly.time.length); i++) {
    const code = WMO[wx.hourly.weather_code[i]] || ["", ""];
    out.push({
      hour: wx.hourly.time[i].slice(11, 13),
      emoji: code[0],
      temp: Math.round(wx.hourly.temperature_2m[i]),
      pop: wx.hourly.precipitation_probability ? wx.hourly.precipitation_probability[i] : null
    });
  }
  return out;
}

// ═══════════════════════ WIDGET ═══════════════════════
function headerRow(w, trip, st, wxs, day) {
  const r = row(w, 6);

  const badge = st.phase === "before" ? "出发倒计时"
    : st.phase === "after" ? "行程结束"
    : st.inGap ? "移动中" : "进行中";
  txt(r, badge, { size: 11, color: st.phase === "during" && !st.inGap ? T.now : T.accent, bold: true });

  if (st.phase === "during" || st.phase === "after") {
    txt(r, `${st.now.date.slice(5).replace("-", "/")}（${weekdayJA(st.now.date)}）`, { size: 11, color: T.dim });
  }

  r.addSpacer();

  if (day && day.base) txt(r, day.base, { size: 11, color: T.dim });
  if (wxs) {
    txt(r, wxs.emoji, { size: 12 });
    txt(r, `${wxs.temp}°`, { size: 13, color: T.text, bold: true });
    txt(r, `体感${wxs.feels}°`, { size: 10, color: T.dim });
    if (wxs.lo != null) txt(r, `${wxs.lo}/${wxs.hi}°`, { size: 10, color: T.faint });
    txt(r, `湿${wxs.hum}%`, { size: 10, color: T.faint });
  }
}

function itemLine(parent, item, kindColor, arrow, extra) {
  const r = row(parent, 5);
  txt(r, arrow, { size: 11, color: kindColor, bold: true });
  txt(r, item.start, { size: 11, color: kindColor, bold: true });
  if (extra) txt(r, extra, { size: 10, color: T.faint });
  txt(r, item.title, { size: 12, color: T.text, limit: 1 });
  r.addSpacer();
}

function hourlyStrip(w, hours) {
  if (!hours.length) return;
  w.addSpacer(8);
  const r = row(w, 6);
  for (const h of hours) {
    const cell = col(r, 1);
    cell.setPadding(5, 7, 5, 7);
    cell.backgroundColor = C(T.card);
    cell.cornerRadius = 8;
    cell.centerAlignContent();
    txt(cell, `${h.hour}時`, { size: 9, color: T.faint });
    txt(cell, h.emoji, { size: 13 });
    txt(cell, `${h.temp}°`, { size: 12, color: T.text, bold: true });
    if (h.pop != null) txt(cell, `${h.pop}%`, { size: 9, color: h.pop >= 50 ? T.next : T.faint });
  }
  r.addSpacer();
}

function renderCountdown(w, trip, st, wxs, day) {
  headerRow(w, trip, st, wxs, day);
  w.addSpacer(10);

  txt(w, fmtGap(st.minsTo), { size: 34, color: T.accent, bold: true });
  const n = st.next;
  txt(w, `${n.day.date.slice(5).replace("-", "/")}（${weekdayJA(n.day.date)}）${n.start} · ${n.title}`,
      { size: 12, color: T.dim, limit: 2 });

  const urgent = (trip.todos || []).filter(t => t.urgent);
  if (urgent.length) {
    w.addSpacer(10);
    const hr = row(w, 4);
    txt(hr, "待办", { size: 11, color: T.dim });
    hr.addSpacer();
    txt(hr, `${urgent.length} 项必办`, { size: 11, color: T.warn, bold: true });
    w.addSpacer(4);
    for (const t of urgent.slice(0, 4)) {
      const r = row(w, 5);
      txt(r, "●", { size: 9, color: T.warn });
      txt(r, `${t.icon ? t.icon + " " : ""}${t.text}`, { size: 11, color: T.text, limit: 1 });
      r.addSpacer();
    }
  }
}

function renderFinished(w, trip, st) {
  w.addSpacer();
  txt(w, trip.meta.finishedMessage || "おつかれさまでした", { size: 22, color: T.text, bold: true });
  txt(w, trip.meta.title, { size: 12, color: T.dim, limit: 2 });
  w.addSpacer();
}

function renderNow(w, trip, st, wxs, hours, day, family) {
  headerRow(w, trip, st, wxs, day);
  w.addSpacer(6);

  const cur = st.current;
  if (cur) {
    txt(w, `${KIND_ICON[cur.kind] || "📍"} ${cur.title}`, { size: 17, color: T.text, bold: true, limit: 2 });
    const r = row(w, 6);
    txt(r, `${cur.start}${cur.end ? "–" + cur.end : ""}`, { size: 12, color: T.now, bold: true });
    txt(r, st.inGap ? "已结束" : "进行中", { size: 11, color: T.dim });
    if (cur.durationMin) txt(r, `约${cur.durationMin}分`, { size: 10, color: T.faint });
    r.addSpacer();
    if (cur.sub && family !== "small") txt(w, cur.sub, { size: 11, color: T.dim, limit: 1 });
  }

  if (family !== "small") hourlyStrip(w, hours);

  w.addSpacer(8);
  if (st.prev && st.prev !== st.current) itemLine(w, st.prev, T.prev, "↑");
  if (st.next) {
    itemLine(w, st.next, T.next, "↓", `${fmtGap(st.next.startMin - st.nowMin)}后`);
    if (family === "large" && st.next.highlights && st.next.highlights.length) {
      w.addSpacer(4);
      for (const h of st.next.highlights.slice(0, 3)) {
        const r = row(w, 5);
        txt(r, "·", { size: 11, color: T.faint });
        txt(r, h, { size: 10, color: T.dim, limit: 2 });
        r.addSpacer();
      }
    }
    if (family === "large" && st.next.transit && st.next.transit.detail) {
      w.addSpacer(4);
      const r = row(w, 5);
      txt(r, "🚏", { size: 10 });
      txt(r, st.next.transit.detail, { size: 10, color: T.faint, limit: 2 });
      r.addSpacer();
    }
    if (family === "large" && st.next.warn) {
      w.addSpacer(4);
      const r = row(w, 5);
      txt(r, "⚠️", { size: 10 });
      txt(r, st.next.warn, { size: 10, color: T.warn, limit: 2 });
      r.addSpacer();
    }
  }
}

async function buildWidget(trip) {
  const tz = trip.meta.timezone || "Asia/Tokyo";
  const variant = trip.meta.defaultVariant || null;
  const timeline = buildTimeline(trip, variant);
  const st = resolveState(trip, timeline, tz);

  const w = new ListWidget();
  w.backgroundColor = C(T.bg);
  w.setPadding(14, 14, 12, 14);
  if (trip.meta.webUrl) w.url = trip.meta.webUrl;
  w.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60 * 1000);

  const family = config.widgetFamily || "medium";

  if (st.phase === "after") { renderFinished(w, trip, st); return w; }

  const day = st.phase === "before"
    ? (st.next ? st.next.day : trip.days[0])
    : dayFor(trip, st.now.date);

  const geo = (st.current && st.current.geo) || (day && day.geo) || null;
  const wx = await loadWeather(geo, tz);
  const wxs = weatherSummary(wx);
  const hours = hourlySlice(wx, tz, family === "large" ? 6 : 5);

  if (st.phase === "before") renderCountdown(w, trip, st, wxs, day);
  else renderNow(w, trip, st, wxs, hours, day, family);

  w.addSpacer();
  const foot = row(w, 4);
  foot.addSpacer();
  const p = partsInTZ(new Date(), tz);
  txt(foot, `更新 ${p.hour}:${p.minute}`, { size: 9, color: T.faint });

  return w;
}

// ═══════════════════════ MAIN ═══════════════════════
async function main() {
  let widget;
  try {
    const trip = await loadTrip();
    widget = await buildWidget(trip);
  } catch (e) {
    widget = new ListWidget();
    widget.backgroundColor = C(T.bg);
    widget.setPadding(14, 14, 14, 14);
    txt(widget, "⚠️ Trip Widget", { size: 14, color: T.warn, bold: true });
    widget.addSpacer(4);
    txt(widget, String(e.message || e), { size: 11, color: T.dim, limit: 4 });
    widget.addSpacer(6);
    txt(widget, "检查 CONFIG.tripUrl 或 trip.json 是否在 Scriptable 的 iCloud 文件夹里", { size: 10, color: T.faint, limit: 3 });
  }

  if (config.runsInWidget) {
    Script.setWidget(widget);
  } else {
    const family = args.queryParameters?.size || "medium";
    if (family === "small") await widget.presentSmall();
    else if (family === "large") await widget.presentLarge();
    else await widget.presentMedium();
  }
  Script.complete();
}

await main();

<div align="center">

# Trip Widget Kit

**Turn a travel plan into something you understand at a glance**

One JSON file → an iOS home-screen widget + an offline web app.<br>
No API key, no dependencies, no build step.

English · [简体中文](README.md) · [日本語](README.ja.md)

<img src="xiaohongshu/assets/hero.png" width="720" alt="Trip Widget Kit">

</div>

---

## What this is

The least useful thing on a trip is an itinerary document you have to open, scroll, and search.

This kit turns an itinerary into **something you never have to open**. Unlock the phone and you already know what you are doing now, what is next, how long you have, how hot it is *where you actually are*, and whether it is about to rain. One tap opens the map.

- 🕐 **Resolves against the clock** — previous / current / next, and an automatic countdown before departure
- 🌤 **Weather follows the itinerary** — Shirakawa-go's weather on the Shirakawa-go day, not your home city's. Feels-like, UV index, hourly precipitation probability
- 🗺 **One-tap maps** — opens in Google Maps or Apple Maps
- 📋 **Pre-trip checklist** — anything needing a phone call stays pinned during the countdown
- 🔀 **Plan variants** — "car for the whole trip" and "car for two days" are different itineraries; one toggle
- ✈️ **Works offline** — the data is inlined into the HTML

---

## Run it in 60 seconds

```bash
git clone https://github.com/fsitao/trip-widget-kit.git
cd trip-widget-kit
npm install
npm test          # 30 tests, should be all green
npm run serve     # → http://localhost:8080
```

You will see the bundled example running: a real 5-day trip through Kanazawa, Toyama and Shirakawa-go.

**On your phone**: see [docs/SETUP.md](docs/SETUP.md) — written for non-developers, about 10 minutes.

---

## Use your own trip

One file changes.

```bash
cp data/example-kanazawa-obon-2026.json data/my-trip.json
# edit data/my-trip.json
npm run test:schema                       # validate
node scripts/build.mjs data/my-trip.json  # → dist/index.html, self-contained
```

A minimal trip:

```jsonc
{
  "meta": {
    "id": "tokyo-weekend",
    "title": "Tokyo Weekend",
    "timezone": "Asia/Tokyo",     // the destination's zone, not yours
    "startDate": "2026-09-12",
    "endDate": "2026-09-13"
  },
  "days": [{
    "date": "2026-09-12",
    "base": "Shibuya",
    "geo": { "lat": 35.6595, "lon": 139.7005 },   // weather anchor only
    "items": [{
      "start": "10:00", "end": "11:30",
      "title": "teamLab Borderless",
      "kind": "sight",
      "map": "teamLab Borderless Azabudai Hills Tokyo",  // search string, not coordinates
      "durationMin": 90,
      "booking": "required",
      "warn": "Timed tickets only — nothing sold at the door",
      "highlights": ["Book the first slot; it is genuinely empty before 10am"]
    }]
  }]
}
```

Full field reference: [skill/references/trip-schema.md](skill/references/trip-schema.md)

---

## Let an AI write the JSON

The repo ships a **skill** ([`skill/SKILL.md`](skill/SKILL.md)). Hand it to Claude / Cursor / any agent that can read files, then say:

> Here is my itinerary (paste your note / doc / screenshot). Generate trip.json following the trip-widget-kit skill.

The skill encodes a workflow. The part that earns its keep is the **closure audit**:

> Check trip dates × weekday × known closure rules. Monday closures, public holidays, and the "closed the following day if the regular closing day is a holiday" rule — that last one is the killer, and almost no guide states it.

A real case: on one trip Aug 11 was both a public holiday **and** the second Tuesday of the month. A bathhouse closes on the 2nd and 4th Tuesday, "or the next day if that falls on a holiday" — so it was actually **closed on Wednesday Aug 12**, exactly the day the itinerary sent the traveller there. No listing site says this directly. Only the audit catches it.

---

## Layout

```
data/
  trip.schema.json                  JSON Schema (draft-07) — the contract
  example-kanazawa-obon-2026.json   a complete real trip: 5 days, 50 items
widget/
  trip-widget.js                    Scriptable widget, one file, no deps
web/
  index.html                        companion web app, one file, no deps
skill/
  SKILL.md                          the reusable AI skill
  references/                       schema / Scriptable / weather API
scripts/
  build.mjs                         inline the JSON into the HTML
  serve.mjs                         zero-dependency static server
test/
  schema.test.mjs                   validates every trip in data/
  timeline.test.mjs                 scheduling logic: timezone, variants, prev/next
  render.test.mjs                   jsdom pass over all six tabs at three points in time
docs/
  SETUP.md                          step-by-step install for non-developers
```

---

## Design decisions

**The itinerary is not parsed at runtime.** An early version had the widget read Apple Notes and regex out times and places. It broke the first time a bullet was reformatted. An itinerary is fixed data — parse it once, emit clean JSON.

**`map` is a search string, not coordinates.** `"Myoryuji Ninja Temple Kanazawa Ishikawa"` beats a lat/lon pair: it survives the venue moving, renders a real place card with hours and reviews, and the same string works in both Google Maps and Apple Maps.

**`geo` belongs to the day, not the item.** It only feeds the weather lookup, and weather does not vary across a city. Override it per item only when that stop is genuinely far from the day's base.

**Weather is Open-Meteo.** Free, no signup, no key, includes a UV index. The keyless part matters more than accuracy: anyone who clones this can run it immediately instead of registering for an account first.

**Wall-clock times.** Every time in the file is local to the destination, with no offset. Both renderers convert "now" into that zone with `Intl.DateTimeFormat` before comparing. Exact for zones without DST; a countdown can drift by an hour across a DST transition, which is acceptable here.

---

## Requirements

- **iPhone widget**: [Scriptable](https://scriptable.app/) (free, App Store)
- **Web app**: any browser. To host it, drop one file on Cloudflare Pages / GitHub Pages / Netlify
- **Development**: Node 18+ (only for tests and the build script)

---

## Build an Android APK with GitHub Actions

1. Fork this repository to your GitHub account.
2. In your fork, edit `web/trip.json` and commit the change to the default branch.
3. Open the **Actions** tab in your fork. If GitHub asks you to enable Actions first, enable them.
4. Select **Build Android APK**, click **Run workflow**, and confirm the run.
5. When the run finishes, open it and download `trip-widget-debug-apk` under **Artifacts**.
6. Extract the artifact to get `app-debug.apk`, which is intended for installation and testing.

---

## License

MIT © fsitao

The example trip data is MIT too — fork it, gut it, make it yours.

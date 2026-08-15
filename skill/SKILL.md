---
name: trip-widget
description: Turn a travel itinerary into a live iOS home-screen widget and an offline web app. Use when the user has a trip plan (in a note, a doc, a chat, or just in their head) and wants it to become something glanceable — "what am I doing now / next", weather where they actually are, one-tap map links. Also use when they ask to update, extend, or re-generate an existing trip.json.
---

# Trip Widget

Turn an itinerary into `trip.json`, then into a Scriptable widget + a single-file web app.

The whole point: **the traveller should never have to open a document while travelling.** They glance at the home screen and know what is happening now, what is next, how long they have, and whether it is about to rain.

---

## When to use this

- "Make my trip plan into a widget"
- "I have a 5-day itinerary in Notes, can I see it on my home screen"
- "Add day 6 to my trip widget"
- "Regenerate the widget, I changed hotels"

Not for: generic trip *planning* with no intent to build an artifact. Plan first, then run this.

---

## Workflow

### 1. Get the itinerary

Accept whatever they have: Markdown, a screenshot, an Apple Note, a chat scroll-back, a photo of a printout. Do not make them reformat it.

**Do not build a runtime parser for their note.** An itinerary is fixed data — parse it once, now, with your own reading, and emit clean JSON. A regex-based parser over rich-text HTML is the most fragile part of any design like this and it will break the first time they edit a bullet.

### 2. Fill the gaps by research

A widget is only useful if each stop carries information the traveller does not already have. For every item, try to establish:

| Field | Why it matters on a phone at 9am |
|---|---|
| `durationMin` | Answers "do I have time for this before lunch" |
| `hours` | Answers "is it even open now" |
| `warn` | **The highest-value field.** Closure days, seasonal limits, reservation-only |
| `highlights` | 1–4 lines on *why it is worth the time* — not a description |
| `transit` | Which stop, which bay, which exit. Not "take the bus" |
| `booking` | `required` items must also appear in `todos` |
| `cost` | Rough is fine; prevents the ATM scramble |

Search the official site for anything time-sensitive. Third-party aggregators copy stale hours.

### 3. Run the closure audit — do this every single time

This is the step that earns the widget its keep. Before writing the JSON, build a small table of *trip dates × weekday × known closures* and check every stop against it.

Things that repeatedly bite:

- **Weekly closures.** Museums close Mondays across much of Japan and Europe. If a Monday falls in the trip, that day must be an out-of-town day.
- **The "closed the day after a holiday" rule.** Many venues write 定休日: 月曜（祝日の場合は翌日）. If the Monday is a public holiday they open, and close Tuesday instead. Same pattern exists for "2nd and 4th Tuesday" style rules.
- **Public holidays inside the window.** They move closures *and* they wreck traffic and parking.
- **Seasonal menu or exhibit limits.** A dish that only exists Nov–Feb should not be a headline reason to visit in August.
- **Last-admission times** that are 30–60 min before closing.

Write every finding into `warn` on the item, and put the phone number in `todos` if it needs a call to confirm.

> Worked example: a trip covering Aug 8–12 2026. Aug 11 is 山の日, a public holiday, *and* the 2nd Tuesday. A bathhouse closing "2nd & 4th Tuesday, or the next day if that is a holiday" is therefore **closed on Wednesday Aug 12** — the day the itinerary sent the traveller there. Caught only by running the audit; no listing site states it directly.

### 4. Write `trip.json`

Follow `references/trip-schema.md`. Validate before shipping:

```bash
npm i && npm run test:schema
```

### 5. Ship it

```bash
node scripts/build.mjs data/your-trip.json   # → dist/index.html, self-contained
npm run serve                                # local preview
```

Then walk them through `docs/SETUP.md` (Scriptable install, widget parameter, home-screen placement).

---

## Data rules that are easy to get wrong

**Times are wall-clock in `meta.timezone`.** Never write UTC, never write offsets. `"start": "09:30"` means 09:30 where the traveller is standing. The renderer compares wall-clock minutes, which is exact for zones without DST and off by at most an hour across a DST boundary.

**`map` is a search string, not coordinates.** `"map": "妙立寺 忍者寺 金沢市 石川県"` beats a lat/lon pair: it survives the venue moving, it renders a real place card with hours and reviews, and it works in both Google and Apple Maps. Format: `<name> <city> <prefecture-or-state>`.

**`geo` belongs on the day, not the item.** It is only used for the weather lookup, and weather does not vary across a city. Put it on an item only when that item is genuinely far from the day's base — a mountain pass, an island, a different prefecture.

**`highlights` answer "why bother", not "what is it".**

- ✗ "A garden built by the Maeda clan, one of the three great gardens of Japan."
- ✓ "Free entry 4:00–6:45 in summer — no tour groups, just locals doing stretches. The pond reflection only happens at this hour."

**`warn` is for things that ruin the stop**, not general advice. Closed Mondays, reservation-only, no photos, last admission 30 min early. If it would make someone turn around at the door, it is a `warn`.

**`variant` models real forks**, e.g. renting a car for the whole trip vs. two days. Tag only the items that differ; everything shared stays `"both"`. Two variants is usually the ceiling — more and the traveller stops trusting it.

**Order `todos` by consequence of forgetting.** Anything with a phone number and limited capacity goes first and gets `urgent: true`.

---

## Anti-patterns

| Don't | Do |
|---|---|
| Parse the source note at runtime | Convert once, ship JSON |
| Hard-code trip content in the widget or HTML | Everything through `trip.json` |
| Pack 12 items into a travel day | 5–8 real stops; leave gaps — the widget shows "移動中" gracefully |
| Copy hours from a blog | Check the official site, and add `warn` if you could not confirm |
| Precise coordinates for every shop | Search strings; coordinates only for the day's weather anchor |
| A weather API needing a key | Open-Meteo: free, keyless, includes UV index |

---

## Files in this kit

```
data/trip.schema.json     JSON Schema (draft-07) — the contract
data/example-*.json       A complete, real, validated trip
widget/trip-widget.js     Scriptable widget (single file, no deps)
web/index.html            Companion web app (single file, no deps)
scripts/build.mjs         Inline the JSON → one self-contained HTML
test/                     Schema, scheduling logic, and DOM render tests
docs/SETUP.md             Install path for a non-developer
```

References:

- `references/trip-schema.md` — every field, with worked examples
- `references/scriptable-guide.md` — the Scriptable API subset used, and its traps
- `references/weather-api.md` — Open-Meteo parameters and WMO code mapping

---

## Checklist before you hand it over

- [ ] `npm test` passes (schema + logic + render)
- [ ] Closure audit run against every trip date; findings written into `warn`
- [ ] Every `booking: required` item also exists in `todos` with a phone number
- [ ] Every item has either `durationMin` or an `end` time
- [ ] `meta.timezone` is the destination's zone, not the user's home zone
- [ ] `meta.webUrl` points at where the web app is actually hosted (the widget deep-links there on tap)
- [ ] Opened `dist/index.html` and clicked through all tabs at three simulated times: before, during, after

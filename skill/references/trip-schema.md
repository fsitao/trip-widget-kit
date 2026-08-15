# `trip.json` — field reference

The single source of truth. The widget and the web app read this and nothing else.
Machine-checkable contract: [`data/trip.schema.json`](../../data/trip.schema.json) (JSON Schema draft-07).

```bash
npm run test:schema   # validates every file in data/
```

---

## Top level

```jsonc
{
  "meta":    { ... },   // required
  "todos":   [ ... ],   // optional — pre-trip checklist
  "days":    [ ... ],   // required
  "phrases": [ ... ],   // optional — local-language lines
  "links":   [ ... ]    // optional — reference links
}
```

---

## `meta`

| Field | Req | Notes |
|---|---|---|
| `id` | ✓ | kebab-case slug, e.g. `kanazawa-obon-2026` |
| `title` | ✓ | Shown in the web app footer and as the document title |
| `subtitle` | | e.g. `2026/8/8（土）– 8/12（水）` |
| `timezone` | ✓ | IANA zone of the **destination**. Every time in the file is wall-clock in this zone. |
| `lang` | | `zh` \| `en` \| `ja` |
| `startDate` / `endDate` | ✓ | `YYYY-MM-DD` |
| `webUrl` | | Where the web app is hosted. The widget opens this when tapped. |
| `dataUrl` | | Raw URL of this JSON. Set it and the widget refetches instead of using its bundled copy. |
| `finishedMessage` | | Shown after `endDate`. Default `おつかれさまでした`. |
| `variants` | | `[{ id, label, desc }]` — plan forks, see below |
| `defaultVariant` | | Which variant is active on first open |

### Variants

Model a real fork in the plan — "rent a car all four days" vs "only two days".

```jsonc
"variants": [
  { "id": "A", "label": "A 全程车", "desc": "8/9–8/12 全程租车" },
  { "id": "B", "label": "B 2天车", "desc": "只租 8/9、8/10 两天" }
],
"defaultVariant": "B"
```

Then tag only the items that differ. Everything else stays `"both"` (the default) and shows in both.

Two variants is usually the ceiling. Three and the traveller stops trusting the widget.

---

## `todos`

```jsonc
{
  "id": "myoryuji",                       // stable key — checkbox state is stored against it
  "icon": "☎️",
  "text": "妙立寺（忍者寺）预约 8/11 15:00",
  "note": "受付 8:30–17:00・英語可",
  "phone": "076-241-0888",                // rendered as a tel: link
  "url": "https://…",
  "urgent": true,                         // surfaced by the widget during the countdown
  "due": "2026-08-05"
}
```

Order by **consequence of forgetting**, not by date. Anything with a phone number and limited capacity goes first.

Every item with `booking: "required"` must have a matching todo.

---

## `days`

```jsonc
{
  "date": "2026-08-11",
  "label": "金泽市内全日",
  "base": "金沢市内",                       // shown next to the weather
  "geo": { "lat": 36.5613, "lon": 136.6562 },
  "note": "山の日（祝日）。这天绝对不要出城。",
  "warn": "21世紀美術館 月曜休館",
  "items": [ ... ]
}
```

`geo` is **only** used for the weather lookup. City-level precision is correct — weather does not vary across a city.

---

## `items`

```jsonc
{
  "start": "15:00",              // required, HH:MM wall-clock in meta.timezone
  "end": "15:50",
  "title": "妙立寺（忍者寺）",     // required
  "sub": "一行副标题",
  "kind": "sight",               // sight food transit hotel onsen shop rest free
  "variant": "both",             // or a variant id
  "map": "妙立寺 忍者寺 金沢市 石川県",
  "geo": { "lat": 0, "lon": 0 }, // only if far from the day's base
  "durationMin": 50,
  "cost": "大人 1,200円",
  "hours": "9:00–16:00",
  "phone": "076-241-0888",
  "url": "https://…",
  "booking": "required",         // none | recommended | required
  "warn": "完全预约制。未就学児不可。无停车场。",
  "highlights": ["…", "…"],
  "transit": {
    "mode": "bus",               // walk bus train tram car taxi ferry
    "minutes": 15,
    "detail": "金沢駅東口 3番・8番乗り場 →「広坂・21世紀美術館」下車すぐ",
    "from": "金沢駅東口 3番乗り場",
    "to": "広坂・21世紀美術館",
    "fare": "210円"
  }
}
```

### `kind` drives the icon

`sight 📍` `food 🍽` `transit 🚃` `hotel 🏨` `onsen ♨️` `shop 🛍` `rest ☕️` `free ✨`

### `map` — use a search string, not coordinates

```jsonc
"map": "近江町市場 金沢市 石川県"
```

Format `<name> <city> <prefecture/state>`. Better than lat/lon because it survives the venue moving, renders a real place card with hours and reviews, and works in Google Maps *and* Apple Maps from the same string.

### `highlights` — why bother, not what is it

- ✗ "A garden built by the Maeda clan, one of the three great gardens of Japan."
- ✓ "Free entry 4:00–6:45 in summer — no tour groups, just locals doing stretches."
- ✓ "The pond reflection only happens at this hour."

1–4 lines. If you cannot write one, the stop may not deserve the slot.

### `warn` — things that ruin the stop

Closed Mondays. Reservation-only. Last admission 30 min before closing. Seasonal dish not available now. If it would make someone turn around at the door, it is a `warn`.

### `transit` — name the bay and the exit

- ✗ `"detail": "take the bus"`
- ✓ `"detail": "金沢駅東口 3番・8番乗り場 →「広坂・21世紀美術館」下車すぐ"`

---

## `phrases`

```jsonc
{ "group": "餐厅",
  "local": "今日の地物はありますか？",
  "reading": "きょうのじもの",
  "translation": "今天有本地产的（鱼）吗？",
  "note": "⭐ 这句一问，店主态度会变" }
```

## `links`

```jsonc
{ "group": "官方", "label": "兼六園 開園時間", "url": "https://…" }
```

---

## Time semantics

All times are **wall-clock in `meta.timezone`**. No UTC, no offsets.

Both renderers convert "now" into that zone with `Intl.DateTimeFormat`, then compare wall-clock minutes:

```js
Date.UTC(y, m - 1, d, H, M) / 60000
```

Exact for zones without DST. Across a DST transition a countdown can be off by an hour — acceptable for a trip widget, and worth knowing if you build for Europe or North America.

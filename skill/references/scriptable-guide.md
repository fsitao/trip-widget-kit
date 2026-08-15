# Scriptable — the subset this widget uses

[Scriptable](https://scriptable.app/) is a free iOS app that runs JavaScript and can render real home-screen widgets. No Xcode, no developer account, no build step.

## Lifecycle

```js
const w = new ListWidget();
// …build…
if (config.runsInWidget) Script.setWidget(w);   // on the home screen
else await w.presentMedium();                    // previewing inside the app
Script.complete();
```

`config.widgetFamily` is `"small" | "medium" | "large"` — and is **undefined when run inside the app**, so always default it:

```js
const family = config.widgetFamily || "medium";
```

## Layout

Widgets are stacks, not CSS. There is no flexbox, no grid, no wrapping.

```js
const row = w.addStack();
row.layoutHorizontally();
row.centerAlignContent();
row.spacing = 6;

const cell = row.addStack();
cell.layoutVertically();
cell.setPadding(5, 7, 5, 7);
cell.backgroundColor = new Color("#161B22");
cell.cornerRadius = 8;

const t = cell.addText("21時");
t.font = Font.systemFont(9);
t.textColor = new Color("#5A6472");
t.lineLimit = 1;
```

`addSpacer()` with no argument pushes everything apart — the only way to right-align.

**Traps**

- Text does not wrap unless you raise `lineLimit`. Long titles silently truncate.
- There is no scrolling. Content past the bottom is clipped without warning.
- Medium fits roughly 6–7 short lines. Budget accordingly.
- `widget.url` makes the whole widget tappable — set it to the web app.

## Refresh

```js
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
```

This is a **hint**. iOS decides the real cadence based on battery, usage patterns and time of day — expect 15–60 minutes in practice. Never rely on the widget being second-accurate; show ranges and "in 2h30m", not ticking clocks.

## Data in

```js
// remote
const data = await new Request(url).loadJSON();

// beside the script in Scriptable's iCloud folder
const fm = FileManager.iCloud();
const p = fm.joinPath(fm.documentsDirectory(), "trip.json");
await fm.downloadFileFromiCloud(p);          // required — the file may be evicted
const data = JSON.parse(fm.readString(p));
```

`downloadFileFromiCloud` is not optional. iOS offloads files it thinks are unused, and reading without it throws on a device that has been idle.

## Cache

`FileManager.local()` is device-local and survives between runs:

```js
const fm = FileManager.local();
const dir = fm.joinPath(fm.documentsDirectory(), "trip-widget-cache");
if (!fm.fileExists(dir)) fm.createDirectory(dir, true);
fm.writeString(fm.joinPath(dir, "trip.json"), JSON.stringify(data));
fm.modificationDate(path);   // for age-based expiry
```

Always wrap cache reads in `try/catch`. A half-written file from a killed process should degrade, not crash.

## Widget parameter

Long-press the widget → **Edit Widget** → *Parameter*. Read it with:

```js
args.widgetParameter
```

This kit uses it to override the trip URL, so one script can back several widgets — for example a different trip on each home-screen page.

## Timezone

Scriptable runs in the **device** timezone, which is not necessarily the destination's — and changes mid-flight. Never use `getHours()`. Convert explicitly:

```js
new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tokyo",
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hour12: false
}).formatToParts(new Date());
```

Note `hour12: false` can yield `"24"` for midnight in some locales — normalise it to `"00"`.

## Debugging

1. Run inside Scriptable first — errors show with line numbers. On the home screen a failure is just a blank rectangle.
2. Wrap the whole build in `try/catch` and render the error message into the widget. This kit does; it is the difference between "broken" and "your trip URL is wrong".
3. `console.log` output appears in the app's log pane, never on the home screen.

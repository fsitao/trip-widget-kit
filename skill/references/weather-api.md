# Weather — Open-Meteo

[Open-Meteo](https://open-meteo.com/) is used because it is **free, needs no API key, has no signup, allows commercial use under CC-BY, and returns a UV index** — which most free tiers do not.

No key means the widget works the moment someone copies it. That property matters more than raw accuracy here.

## Request

```
https://api.open-meteo.com/v1/forecast
  ?latitude=36.5613&longitude=136.6562
  &current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,uv_index
  &hourly=temperature_2m,precipitation_probability,weather_code
  &daily=temperature_2m_max,temperature_2m_min,uv_index_max
  &timezone=Asia%2FTokyo
  &forecast_days=2
```

Passing `timezone` makes the API return local ISO timestamps (`2026-08-11T14:00`), so the hourly strip can be sliced by string comparison — no offset arithmetic.

## Response shape

```jsonc
{
  "current": {
    "temperature_2m": 27.4,
    "apparent_temperature": 33.1,
    "relative_humidity_2m": 93,
    "precipitation": 0,
    "weather_code": 2,
    "uv_index": 0.0
  },
  "hourly": {
    "time": ["2026-08-11T00:00", ...],
    "temperature_2m": [...],
    "precipitation_probability": [...],
    "weather_code": [...]
  },
  "daily": {
    "temperature_2m_max": [...],
    "temperature_2m_min": [...],
    "uv_index_max": [...]
  }
}
```

## Caching

Both clients cache for **30 minutes**, keyed on coordinates rounded to 2 decimals (~1 km). On network failure they fall back to the stale copy rather than showing nothing — a slightly old temperature beats an empty card on a mountain road.

- Widget → `FileManager.local()` under `trip-widget-cache/`
- Web app → `localStorage`

## WMO weather codes

| Code | | Meaning |
|---|---|---|
| 0 | ☀️ | Clear |
| 1, 2, 3 | 🌤 ⛅️ ☁️ | Mainly clear / partly cloudy / overcast |
| 45, 48 | 🌫 | Fog, rime fog |
| 51, 53, 55 | 🌦 🌧 | Drizzle: light / moderate / dense |
| 56, 57 | 🌧 | Freezing drizzle |
| 61, 63, 65 | 🌦 🌧 | Rain: slight / moderate / heavy |
| 66, 67 | 🌧 | Freezing rain |
| 71, 73, 75, 77 | 🌨 ❄️ | Snow / snow grains |
| 80, 81, 82 | 🌦 🌧 ⛈ | Rain showers |
| 85, 86 | 🌨 ❄️ | Snow showers |
| 95, 96, 99 | ⛈ | Thunderstorm |

The full table lives in `WMO` in both `widget/trip-widget.js` and `web/index.html`.

## UV bands

| Index | Label |
|---|---|
| < 3 | 低 Low |
| 3–6 | 中 Moderate |
| 6–8 | 高 High |
| 8–11 | 很高 Very high |
| ≥ 11 | 极高 Extreme |

## Swapping providers

Both clients isolate the call in one function (`loadWeather` / `weather`). Return an object with the same `current` / `hourly` / `daily` shape and nothing else changes.

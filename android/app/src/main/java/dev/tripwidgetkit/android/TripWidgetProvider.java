package dev.tripwidgetkit.android;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Home-screen widgets backed by the same trip JSON as the Capacitor app. */
public class TripWidgetProvider extends AppWidgetProvider {
    private static final String ACTION_REFRESH =
            "dev.tripwidgetkit.android.action.REFRESH_TRIP_WIDGET";
    private static final String ASSET_NAME = "trip-widget.json";
    private static final String WEATHER_PREFS = "trip_widget_weather";
    private static final String WEATHER_JSON = "json";
    private static final String WEATHER_KEY = "key";
    private static final String WEATHER_UPDATED_AT = "updated_at";
    private static final long REFRESH_MINUTES = 15L;
    private static final long WEATHER_CACHE_MILLIS = 20L * 60_000L;
    private static final int REFRESH_REQUEST_CODE = 7301;
    protected static final int SIZE_SMALL = 0;
    protected static final int SIZE_MEDIUM = 1;
    protected static final int SIZE_LARGE = 2;
    private static final int PHASE_EMPTY = 0;
    private static final int PHASE_BEFORE = 1;
    private static final int PHASE_DURING = 2;
    private static final int PHASE_AFTER = 3;
    private static final ExecutorService WEATHER_EXECUTOR =
            Executors.newSingleThreadExecutor();

    protected int widgetSize() {
        return SIZE_SMALL;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, manager, appWidgetId, widgetSize());
        }
        scheduleRefresh(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(
            Context context,
            AppWidgetManager manager,
            int appWidgetId,
            Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, manager, appWidgetId, newOptions);
        updateWidget(context, manager, appWidgetId, widgetSize());
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (!ACTION_REFRESH.equals(action)
                && !AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(action)
                && !AppWidgetManager.ACTION_APPWIDGET_ENABLED.equals(action)) {
            return;
        }

        Context appContext = context.getApplicationContext();
        BroadcastReceiver.PendingResult pendingResult = goAsync();
        WEATHER_EXECUTOR.execute(() -> {
            try {
                refreshWeather(appContext);
                updateAllWidgets(appContext);
                scheduleRefresh(appContext);
            } finally {
                pendingResult.finish();
            }
        });
    }

    @Override
    public void onEnabled(Context context) {
        super.onEnabled(context);
        scheduleRefresh(context);
    }

    @Override
    public void onDisabled(Context context) {
        super.onDisabled(context);
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager.getAppWidgetIds(new ComponentName(context, TripWidgetProvider.class)).length > 0
                || manager.getAppWidgetIds(
                        new ComponentName(context, TripWidgetMediumProvider.class)).length > 0
                || manager.getAppWidgetIds(
                        new ComponentName(context, TripWidgetLargeProvider.class)).length > 0) {
            return;
        }
        AlarmManager alarmManager =
                (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager != null) {
            alarmManager.cancel(refreshPendingIntent(context));
        }
    }

    private static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] compactIds = manager.getAppWidgetIds(
                new ComponentName(context, TripWidgetProvider.class));
        for (int id : compactIds) updateWidget(context, manager, id, SIZE_SMALL);
        int[] mediumIds = manager.getAppWidgetIds(
                new ComponentName(context, TripWidgetMediumProvider.class));
        for (int id : mediumIds) updateWidget(context, manager, id, SIZE_MEDIUM);
        int[] largeIds = manager.getAppWidgetIds(
                new ComponentName(context, TripWidgetLargeProvider.class));
        for (int id : largeIds) updateWidget(context, manager, id, SIZE_LARGE);
    }

    private static void updateWidget(
            Context context, AppWidgetManager manager, int appWidgetId, int size) {
        int layout = size == SIZE_SMALL
                ? R.layout.trip_widget
                : size == SIZE_MEDIUM ? R.layout.trip_widget_large : R.layout.trip_widget_xlarge;
        RemoteViews views = new RemoteViews(
                context.getPackageName(),
                layout);
        try {
            WidgetModel model = buildModel(context);
            applyCommonViews(views, model, size);
            if (size >= SIZE_MEDIUM) applyMediumViews(views, model);
            if (size == SIZE_LARGE) applyLargeViews(views, model);
        } catch (Exception error) {
            views.setTextViewText(R.id.widget_badge, "数据错误");
            views.setTextViewText(R.id.widget_date, "Trip Widget");
            views.setTextViewText(R.id.widget_title, "无法读取行程");
            views.setTextViewText(R.id.widget_time, safeMessage(error));
            views.setViewVisibility(R.id.widget_next_row, View.GONE);
            views.setTextViewText(R.id.widget_footer, "点击打开 App 检查数据");
            if (size >= SIZE_MEDIUM) {
                views.setTextViewText(R.id.widget_weather_summary, "天气不可用");
                views.setViewVisibility(R.id.widget_weather_row, View.GONE);
                views.setViewVisibility(R.id.widget_todo_block, View.GONE);
                views.setViewVisibility(R.id.widget_previous_row, View.GONE);
            }
        }

        Intent openApp = new Intent(context, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPendingIntent = PendingIntent.getActivity(
                context, 0, openApp,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, openPendingIntent);
        manager.updateAppWidget(appWidgetId, views);
    }

    private static void applyCommonViews(RemoteViews views, WidgetModel model, int size) {
        views.setTextViewText(R.id.widget_badge, model.badge);
        views.setTextViewText(
                R.id.widget_date,
                size >= SIZE_MEDIUM && !model.place.isEmpty()
                        ? model.date + "  " + model.place : model.date);
        views.setTextViewText(R.id.widget_title, model.title);
        views.setTextViewText(R.id.widget_time, model.time);
        views.setTextViewText(R.id.widget_next_label, model.nextLabel);
        views.setTextViewText(R.id.widget_next_title, model.nextTitle);
        views.setViewVisibility(R.id.widget_next_row, model.showNext ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.widget_footer, model.footer);
    }

    private static void applyMediumViews(RemoteViews views, WidgetModel model) {
        views.setTextViewText(R.id.widget_weather_summary, model.weather.summary);
        views.setViewVisibility(
                R.id.widget_weather_row,
                model.phase == PHASE_BEFORE || model.phase == PHASE_DURING
                        ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_todo_block, View.GONE);
        views.setViewVisibility(
                R.id.widget_previous_row,
                model.phase == PHASE_DURING && model.showPrevious
                        ? View.VISIBLE : View.GONE);
        views.setViewVisibility(
                R.id.widget_next_row,
                model.phase != PHASE_AFTER && model.showNext
                        ? View.VISIBLE : View.GONE);

        int[] hourIds = {R.id.widget_hour_1, R.id.widget_hour_2, R.id.widget_hour_3,
                R.id.widget_hour_4, R.id.widget_hour_5};
        int[] iconIds = {R.id.widget_icon_1, R.id.widget_icon_2, R.id.widget_icon_3,
                R.id.widget_icon_4, R.id.widget_icon_5};
        int[] tempIds = {R.id.widget_temp_1, R.id.widget_temp_2, R.id.widget_temp_3,
                R.id.widget_temp_4, R.id.widget_temp_5};
        int[] popIds = {R.id.widget_pop_1, R.id.widget_pop_2, R.id.widget_pop_3,
                R.id.widget_pop_4, R.id.widget_pop_5};
        for (int i = 0; i < 5; i++) {
            WeatherHour hour = model.weather.hours.get(i);
            views.setTextViewText(hourIds[i], hour.hour);
            views.setTextViewText(iconIds[i], hour.icon);
            views.setTextViewText(tempIds[i], hour.temperature);
            views.setTextViewText(popIds[i], hour.precipitation);
        }

        views.setTextViewText(R.id.widget_todo_header, "待办 · " + model.todos.size() + " 项必办");
        int[] todoIds = {R.id.widget_todo_1, R.id.widget_todo_2,
                R.id.widget_todo_3, R.id.widget_todo_4};
        for (int i = 0; i < todoIds.length; i++) {
            boolean visible = i < model.todos.size();
            views.setViewVisibility(todoIds[i], visible ? View.VISIBLE : View.GONE);
            if (visible) views.setTextViewText(todoIds[i], "●  " + model.todos.get(i));
        }

        views.setTextViewText(R.id.widget_previous_label, model.previousLabel);
        views.setTextViewText(R.id.widget_previous_title, model.previousTitle);
    }

    private static void applyLargeViews(RemoteViews views, WidgetModel model) {
        boolean showDetails = model.phase == PHASE_DURING && model.showNext;
        views.setViewVisibility(
                R.id.widget_next_details,
                showDetails ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.widget_detail_highlight_1,
                model.nextHighlights.size() > 0 ? "• " + model.nextHighlights.get(0) : "");
        views.setTextViewText(R.id.widget_detail_highlight_2,
                model.nextHighlights.size() > 1 ? "• " + model.nextHighlights.get(1) : "");
        views.setViewVisibility(
                R.id.widget_detail_highlight_2,
                model.nextHighlights.size() > 1 ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.widget_detail_transit,
                model.nextTransit.isEmpty() ? "交通 · 暂无补充" : "交通 · " + model.nextTransit);
        views.setTextViewText(R.id.widget_detail_warning,
                model.nextWarning.isEmpty() ? "注意 · 暂无" : "注意 · " + model.nextWarning);
    }

    private static WidgetModel buildModel(Context context) throws Exception {
        JSONObject trip = new JSONObject(readAsset(context, ASSET_NAME));
        JSONObject meta = trip.getJSONObject("meta");
        ZoneId zone = ZoneId.of(meta.optString("timezone", "Asia/Tokyo"));
        String defaultVariant = nullable(meta.optString("defaultVariant", ""));
        String tripTitle = meta.optString("title", "Trip Widget");
        String finishedMessage = meta.optString("finishedMessage", "行程结束");

        List<TimelineItem> timeline = buildTimeline(trip, defaultVariant);
        ZonedDateTime zonedNow = ZonedDateTime.now(zone);
        LocalDateTime now = zonedNow.toLocalDateTime();
        JSONObject selectedDay = selectDay(trip, zonedNow.toLocalDate());
        String place = selectedDay == null ? "" : selectedDay.optString("base", "");
        WeatherModel weather = readCachedWeather(context, selectedDay, zone, now);
        List<String> urgentTodos = urgentTodos(trip);
        String date = zonedNow.format(
                DateTimeFormatter.ofPattern("MM/dd E", Locale.SIMPLIFIED_CHINESE));
        String footer = "更新 "
                + zonedNow.format(DateTimeFormatter.ofPattern("HH:mm"))
                + " · 点击打开";

        if (timeline.isEmpty()) {
            return new WidgetModel(
                    "暂无行程", date, tripTitle, "trip.json 中没有行程项目",
                    "", "", false, footer, PHASE_EMPTY, place,
                    weather, urgentTodos, "", "", false);
        }

        TimelineItem first = timeline.get(0);
        TimelineItem last = timeline.get(timeline.size() - 1);
        if (now.isBefore(first.startAt)) {
            long minutes = Math.max(0L, Duration.between(now, first.startAt).toMinutes());
            String nextLabel = urgentTodos.isEmpty() ? "第一站" : urgentTodos.size() + " 项必办";
            return new WidgetModel(
                    "出发倒计时", date, formatGap(minutes),
                    formatItemDate(first) + " · 东京 → 金沢",
                    nextLabel, tripTitle, true, footer, PHASE_BEFORE, place,
                    weather, urgentTodos, "", "", false);
        }

        if (now.isAfter(last.endAt)) {
            return new WidgetModel(
                    "行程结束", date, finishedMessage, tripTitle,
                    "", "", false, footer, PHASE_AFTER, place,
                    weather, urgentTodos, "", "", false);
        }

        TimelineItem current = null;
        TimelineItem previous = null;
        TimelineItem next = null;
        for (int i = 0; i < timeline.size(); i++) {
            TimelineItem item = timeline.get(i);
            if (!now.isBefore(item.startAt) && !now.isAfter(item.endAt)) {
                current = item;
                previous = i > 0 ? timeline.get(i - 1) : null;
                next = i + 1 < timeline.size() ? timeline.get(i + 1) : null;
                break;
            }
            if (item.startAt.isAfter(now)) {
                next = item;
                previous = i > 0 ? timeline.get(i - 1) : null;
                break;
            }
        }

        boolean inGap = current == null;
        if (inGap) current = previous;
        String badge = inGap ? "移动中" : "进行中";
        String title = current == null ? tripTitle : iconFor(current.kind) + " " + current.title;
        String time = current == null
                ? "等待下一站"
                : current.start + "–" + current.end + (inGap ? " · 已结束" : " · 进行中");
        String nextLabel = "";
        String nextTitle = "";
        if (next != null) {
            long minutes = Math.max(0L, Duration.between(now, next.startAt).toMinutes());
            nextLabel = "↓ " + next.start + " · " + formatGap(minutes);
            nextTitle = iconFor(next.kind) + " " + next.title;
        }
        String previousLabel = previous == null ? "" : "↑ " + previous.end;
        String previousTitle = previous == null
                ? "" : iconFor(previous.kind) + " " + previous.title;

        WidgetModel result = new WidgetModel(
                badge, date, title, time, nextLabel, nextTitle, next != null, footer,
                PHASE_DURING, place, weather, urgentTodos,
                previousLabel, previousTitle, previous != null);
        if (next != null) {
            result.nextHighlights.addAll(next.highlights);
            result.nextTransit = next.transit;
            result.nextWarning = next.warning;
        }
        return result;
    }

    private static List<TimelineItem> buildTimeline(JSONObject trip, String variant)
            throws Exception {
        List<TimelineItem> result = new ArrayList<>();
        JSONArray days = trip.getJSONArray("days");
        for (int dayIndex = 0; dayIndex < days.length(); dayIndex++) {
            JSONObject day = days.getJSONObject(dayIndex);
            LocalDate date = LocalDate.parse(day.getString("date"));
            JSONArray items = day.getJSONArray("items");
            for (int itemIndex = 0; itemIndex < items.length(); itemIndex++) {
                JSONObject item = items.getJSONObject(itemIndex);
                String itemVariant = item.optString("variant", "both");
                if (variant != null && !"both".equals(itemVariant) && !variant.equals(itemVariant)) {
                    continue;
                }
                String start = item.optString("start", "00:00");
                String end = item.optString("end", start);
                LocalDateTime startAt = LocalDateTime.of(date, LocalTime.parse(start));
                LocalDateTime endAt = LocalDateTime.of(date, LocalTime.parse(end));
                if (endAt.isBefore(startAt)) endAt = endAt.plusDays(1);
                List<String> highlights = new ArrayList<>();
                JSONArray highlightItems = item.optJSONArray("highlights");
                if (highlightItems != null) {
                    for (int highlightIndex = 0;
                         highlightIndex < highlightItems.length() && highlights.size() < 2;
                         highlightIndex++) {
                        String highlight = highlightItems.optString(highlightIndex, "").trim();
                        if (!highlight.isEmpty()) highlights.add(highlight);
                    }
                }
                String transit = transitSummary(item.optJSONObject("transit"));
                result.add(new TimelineItem(
                        date, start, end,
                        item.optString("title", "未命名行程"),
                        item.optString("kind", "sight"), startAt, endAt,
                        highlights, transit, item.optString("warn", "")));
            }
        }
        result.sort(Comparator.comparing(item -> item.startAt));
        return result;
    }

    private static String transitSummary(JSONObject transit) {
        if (transit == null) return "";
        String detail = transit.optString("detail", "").trim();
        if (!detail.isEmpty()) return detail;
        String mode = transit.optString("mode", "").trim();
        int minutes = transit.optInt("minutes", 0);
        if (mode.isEmpty() && minutes <= 0) return "";
        String modeLabel;
        switch (mode) {
            case "walk": modeLabel = "步行"; break;
            case "car": modeLabel = "驾车"; break;
            case "train": modeLabel = "电车"; break;
            case "bus": modeLabel = "巴士"; break;
            default: modeLabel = mode.isEmpty() ? "移动" : mode;
        }
        return minutes > 0 ? modeLabel + "约 " + minutes + " 分钟" : modeLabel;
    }

    private static JSONObject selectDay(JSONObject trip, LocalDate today) {
        JSONArray days = trip.optJSONArray("days");
        if (days == null || days.length() == 0) return null;
        JSONObject first = days.optJSONObject(0);
        JSONObject last = days.optJSONObject(days.length() - 1);
        for (int i = 0; i < days.length(); i++) {
            JSONObject day = days.optJSONObject(i);
            if (day != null && today.toString().equals(day.optString("date"))) return day;
        }
        if (first != null && today.isBefore(LocalDate.parse(first.optString("date")))) return first;
        return last;
    }

    private static List<String> urgentTodos(JSONObject trip) {
        List<String> result = new ArrayList<>();
        JSONArray todos = trip.optJSONArray("todos");
        if (todos == null) return result;
        for (int i = 0; i < todos.length() && result.size() < 4; i++) {
            JSONObject todo = todos.optJSONObject(i);
            if (todo != null && todo.optBoolean("urgent", false)) {
                result.add(todo.optString("icon", "•") + " " + todo.optString("text", "待办"));
            }
        }
        return result;
    }

    private static void refreshWeather(Context context) {
        HttpURLConnection connection = null;
        try {
            JSONObject trip = new JSONObject(readAsset(context, ASSET_NAME));
            JSONObject meta = trip.getJSONObject("meta");
            ZoneId zone = ZoneId.of(meta.optString("timezone", "Asia/Tokyo"));
            JSONObject day = selectDay(trip, ZonedDateTime.now(zone).toLocalDate());
            if (day == null || day.optJSONObject("geo") == null) return;
            JSONObject geo = day.getJSONObject("geo");
            double latitude = geo.getDouble("lat");
            double longitude = geo.getDouble("lon");
            String key = weatherKey(day, zone);
            SharedPreferences preferences =
                    context.getSharedPreferences(WEATHER_PREFS, Context.MODE_PRIVATE);
            long age = System.currentTimeMillis() - preferences.getLong(WEATHER_UPDATED_AT, 0L);
            if (key.equals(preferences.getString(WEATHER_KEY, ""))
                    && age >= 0L && age < WEATHER_CACHE_MILLIS
                    && !preferences.getString(WEATHER_JSON, "").isEmpty()) return;

            String endpoint = String.format(
                    Locale.US,
                    "https://api.open-meteo.com/v1/forecast"
                            + "?latitude=%.4f&longitude=%.4f"
                            + "&current=temperature_2m,apparent_temperature,weather_code"
                            + "&hourly=temperature_2m,precipitation_probability,weather_code"
                            + "&daily=temperature_2m_max,temperature_2m_min"
                            + "&timezone=%s&forecast_days=2",
                    latitude, longitude,
                    URLEncoder.encode(zone.getId(), StandardCharsets.UTF_8.name()));
            connection = (HttpURLConnection) new URL(endpoint).openConnection();
            connection.setConnectTimeout(7000);
            connection.setReadTimeout(7000);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("User-Agent", "TripWidgetKit-Android/1.0");
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) return;
            String json = readStream(connection.getInputStream());
            new JSONObject(json);
            preferences.edit()
                    .putString(WEATHER_KEY, key)
                    .putString(WEATHER_JSON, json)
                    .putLong(WEATHER_UPDATED_AT, System.currentTimeMillis())
                    .apply();
        } catch (Exception ignored) {
            // Existing cache and placeholders keep the widget useful while offline.
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static WeatherModel readCachedWeather(
            Context context, JSONObject day, ZoneId zone, LocalDateTime now) {
        if (day == null) return WeatherModel.empty();
        try {
            SharedPreferences preferences =
                    context.getSharedPreferences(WEATHER_PREFS, Context.MODE_PRIVATE);
            if (!weatherKey(day, zone).equals(preferences.getString(WEATHER_KEY, ""))) {
                return WeatherModel.empty();
            }
            String raw = preferences.getString(WEATHER_JSON, "");
            if (raw.isEmpty()) return WeatherModel.empty();
            JSONObject weather = new JSONObject(raw);
            JSONObject current = weather.optJSONObject("current");
            int currentTemp = current == null
                    ? 0 : (int) Math.round(current.optDouble("temperature_2m", 0));
            int currentCode = current == null ? -1 : current.optInt("weather_code", -1);
            int low = currentTemp;
            int high = currentTemp;
            JSONObject daily = weather.optJSONObject("daily");
            if (daily != null) {
                JSONArray lows = daily.optJSONArray("temperature_2m_min");
                JSONArray highs = daily.optJSONArray("temperature_2m_max");
                if (lows != null && lows.length() > 0) low = (int) Math.round(lows.optDouble(0, currentTemp));
                if (highs != null && highs.length() > 0) high = (int) Math.round(highs.optDouble(0, currentTemp));
            }

            List<WeatherHour> hours = new ArrayList<>();
            JSONObject hourly = weather.optJSONObject("hourly");
            if (hourly != null) {
                JSONArray times = hourly.optJSONArray("time");
                JSONArray temperatures = hourly.optJSONArray("temperature_2m");
                JSONArray probabilities = hourly.optJSONArray("precipitation_probability");
                JSONArray codes = hourly.optJSONArray("weather_code");
                if (times != null && temperatures != null && probabilities != null && codes != null) {
                    LocalDateTime startHour = now.withMinute(0).withSecond(0).withNano(0);
                    for (int i = 0; i < times.length() && hours.size() < 5; i++) {
                        LocalDateTime hourTime = LocalDateTime.parse(times.optString(i));
                        if (hourTime.isBefore(startHour)) continue;
                        hours.add(new WeatherHour(
                                hourTime.format(DateTimeFormatter.ofPattern("HH时")),
                                weatherIcon(codes.optInt(i, -1)),
                                Math.round(temperatures.optDouble(i, 0)) + "°",
                                probabilities.optInt(i, 0) + "%"));
                    }
                }
            }
            while (hours.size() < 5) hours.add(WeatherHour.empty());
            String summary = weatherIcon(currentCode) + " " + currentTemp
                    + "° · 低 " + low + "° / 高 " + high + "°";
            return new WeatherModel(summary, hours);
        } catch (Exception ignored) {
            return WeatherModel.empty();
        }
    }

    private static String weatherKey(JSONObject day, ZoneId zone) {
        JSONObject geo = day.optJSONObject("geo");
        if (geo == null) return "";
        return day.optString("date") + "|" + geo.optDouble("lat")
                + "|" + geo.optDouble("lon") + "|" + zone.getId();
    }

    private static String weatherIcon(int code) {
        if (code == 0) return "☀";
        if (code == 1 || code == 2) return "🌤";
        if (code == 3) return "☁";
        if (code == 45 || code == 48) return "🌫";
        if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "🌧";
        if (code >= 71 && code <= 77) return "🌨";
        if (code >= 95) return "⛈";
        return "·";
    }

    private static String formatItemDate(TimelineItem item) {
        return item.date.format(DateTimeFormatter.ofPattern("MM/dd")) + " " + item.start;
    }

    private static String formatGap(long minutes) {
        if (minutes < 60L) return minutes + " 分钟";
        long hours = minutes / 60L;
        long remainingMinutes = minutes % 60L;
        if (hours < 24L) {
            return remainingMinutes == 0L
                    ? hours + " 小时" : hours + " 小时 " + remainingMinutes + " 分";
        }
        long days = hours / 24L;
        return days + " 天 " + (hours % 24L) + " 小时";
    }

    private static String iconFor(String kind) {
        switch (kind) {
            case "food": return "🍽";
            case "transit": return "🚃";
            case "hotel": return "🏨";
            case "onsen": return "♨";
            case "shop": return "🛍";
            case "rest": return "☕";
            case "free": return "✨";
            default: return "📍";
        }
    }

    private static String readAsset(Context context, String name) throws Exception {
        return readStream(context.getAssets().open(name));
    }

    private static String readStream(InputStream input) throws Exception {
        try (InputStream source = input;
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int read;
            while ((read = source.read(buffer)) != -1) output.write(buffer, 0, read);
            return output.toString(StandardCharsets.UTF_8.name());
        }
    }

    private static void scheduleRefresh(Context context) {
        AlarmManager alarmManager =
                (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;
        long triggerAt = System.currentTimeMillis() + REFRESH_MINUTES * 60_000L;
        alarmManager.setAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP, triggerAt, refreshPendingIntent(context));
    }

    private static PendingIntent refreshPendingIntent(Context context) {
        Intent intent = new Intent(context, TripWidgetProvider.class).setAction(ACTION_REFRESH);
        return PendingIntent.getBroadcast(
                context, REFRESH_REQUEST_CODE, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static String nullable(String value) {
        return value == null || value.trim().isEmpty() ? null : value;
    }

    private static String safeMessage(Exception error) {
        String message = error.getMessage();
        return message == null || message.trim().isEmpty()
                ? error.getClass().getSimpleName() : message;
    }

    private static final class TimelineItem {
        final LocalDate date;
        final String start;
        final String end;
        final String title;
        final String kind;
        final LocalDateTime startAt;
        final LocalDateTime endAt;
        final List<String> highlights;
        final String transit;
        final String warning;

        TimelineItem(
                LocalDate date, String start, String end, String title, String kind,
                LocalDateTime startAt, LocalDateTime endAt,
                List<String> highlights, String transit, String warning) {
            this.date = date;
            this.start = start;
            this.end = end;
            this.title = title;
            this.kind = kind;
            this.startAt = startAt;
            this.endAt = endAt;
            this.highlights = highlights;
            this.transit = transit;
            this.warning = warning;
        }
    }

    private static final class WidgetModel {
        final String badge;
        final String date;
        final String title;
        final String time;
        final String nextLabel;
        final String nextTitle;
        final boolean showNext;
        final String footer;
        final int phase;
        final String place;
        final WeatherModel weather;
        final List<String> todos;
        final String previousLabel;
        final String previousTitle;
        final boolean showPrevious;
        final List<String> nextHighlights = new ArrayList<>();
        String nextTransit = "";
        String nextWarning = "";

        WidgetModel(
                String badge, String date, String title, String time,
                String nextLabel, String nextTitle, boolean showNext, String footer,
                int phase, String place, WeatherModel weather, List<String> todos,
                String previousLabel, String previousTitle, boolean showPrevious) {
            this.badge = badge;
            this.date = date;
            this.title = title;
            this.time = time;
            this.nextLabel = nextLabel;
            this.nextTitle = nextTitle;
            this.showNext = showNext;
            this.footer = footer;
            this.phase = phase;
            this.place = place;
            this.weather = weather;
            this.todos = todos;
            this.previousLabel = previousLabel;
            this.previousTitle = previousTitle;
            this.showPrevious = showPrevious;
        }
    }

    private static final class WeatherModel {
        final String summary;
        final List<WeatherHour> hours;

        WeatherModel(String summary, List<WeatherHour> hours) {
            this.summary = summary;
            this.hours = hours;
        }

        static WeatherModel empty() {
            List<WeatherHour> hours = new ArrayList<>();
            for (int i = 0; i < 5; i++) hours.add(WeatherHour.empty());
            return new WeatherModel("天气更新中", hours);
        }
    }

    private static final class WeatherHour {
        final String hour;
        final String icon;
        final String temperature;
        final String precipitation;

        WeatherHour(String hour, String icon, String temperature, String precipitation) {
            this.hour = hour;
            this.icon = icon;
            this.temperature = temperature;
            this.precipitation = precipitation;
        }

        static WeatherHour empty() {
            return new WeatherHour("--", "·", "--°", "--%");
        }
    }
}

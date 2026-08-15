#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generate the promo mockups in xiaohongshu/assets/ from pure SVG.

    pip install cairosvg
    python3 scripts/make-mockups.py

No headless browser, no screenshots, no emoji font needed — every icon is
drawn as vector paths so it renders identically everywhere.
"""

import os
import cairosvg

OUT = os.path.join(os.path.dirname(__file__), "..", "xiaohongshu", "assets")
os.makedirs(OUT, exist_ok=True)

# ── palette (matches widget/trip-widget.js) ─────────────────────
BG      = "#0E1116"
CARD    = "#161B22"
CARD2   = "#1C232B"
LINE    = "#252C36"
TX      = "#F2F4F7"
DIM     = "#8B949E"
FAINT   = "#5A6472"
ACCENT  = "#FF8A3D"
NEXT    = "#4FA3FF"
WARN    = "#FF5C5C"
OK      = "#3FB950"

F = "Noto Sans CJK SC, Noto Sans CJK JP, sans-serif"


def esc(s):
    return (str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))


def t(x, y, s, size=13, fill=TX, weight="400", anchor="start", op=1.0, ls=0):
    return (f'<text x="{x}" y="{y}" font-family="{F}" font-size="{size}" fill="{fill}" '
            f'font-weight="{weight}" text-anchor="{anchor}" opacity="{op}" '
            f'letter-spacing="{ls}">{esc(s)}</text>')


def rect(x, y, w, h, r=0, fill=CARD, stroke=None, sw=1, op=1.0):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ""
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}"{s} opacity="{op}"/>'


# ── vector weather glyphs (no emoji font required) ──────────────
def sun(cx, cy, r=8, fill="#FFC24B"):
    rays = "".join(
        f'<line x1="{cx}" y1="{cy - r - 3}" x2="{cx}" y2="{cy - r - 6}" '
        f'stroke="{fill}" stroke-width="1.6" stroke-linecap="round" '
        f'transform="rotate({a} {cx} {cy})"/>' for a in range(0, 360, 45))
    return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}"/>{rays}'


def cloud(cx, cy, s=1.0, fill="#C9D3DE"):
    return (f'<g transform="translate({cx} {cy}) scale({s})">'
            f'<circle cx="-7" cy="1" r="6" fill="{fill}"/>'
            f'<circle cx="1" cy="-3" r="8" fill="{fill}"/>'
            f'<circle cx="9" cy="1" r="6" fill="{fill}"/>'
            f'<rect x="-13" y="1" width="26" height="7" rx="3.5" fill="{fill}"/></g>')


def sun_cloud(cx, cy, s=1.0):
    return (f'<g transform="translate({cx} {cy}) scale({s})">'
            + sun(-5, -5, 7) + cloud(3, 4, .85) + '</g>')


def drop(cx, cy, fill=NEXT, s=1.0):
    return (f'<path transform="translate({cx} {cy}) scale({s})" '
            f'd="M0,-6 C3.6,-1.6 5,0.6 5,2.6 A5,5 0 0 1 -5,2.6 C-5,0.6 -3.6,-1.6 0,-6 Z" fill="{fill}"/>')


def arrow_up(cx, cy, fill=DIM, s=1.0):
    return (f'<path transform="translate({cx} {cy}) scale({s})" d="M0,-5 L4,1 L1.4,1 L1.4,5 '
            f'L-1.4,5 L-1.4,1 L-4,1 Z" fill="{fill}"/>')


def arrow_down(cx, cy, fill=NEXT, s=1.0):
    return (f'<path transform="translate({cx} {cy}) scale({s})" d="M0,5 L4,-1 L1.4,-1 L1.4,-5 '
            f'L-1.4,-5 L-1.4,-1 L-4,-1 Z" fill="{fill}"/>')


def pin(cx, cy, fill=ACCENT, s=1.0):
    return (f'<g transform="translate({cx} {cy}) scale({s})">'
            f'<path d="M0,7 C0,7 6,-0.5 6,-4 A6,6 0 1 0 -6,-4 C-6,-0.5 0,7 0,7 Z" fill="{fill}"/>'
            f'<circle cx="0" cy="-4" r="2.2" fill="{BG}"/></g>')


# ── phone frame ────────────────────────────────────────────────
PW, PH = 390, 800          # logical phone size


def phone(inner, label=None, x=0, y=0, scale=1.0):
    """Wrap content in an iPhone-ish frame."""
    g = [f'<g transform="translate({x} {y}) scale({scale})">']
    g.append(f'<rect x="-10" y="-10" width="{PW+20}" height="{PH+20}" rx="52" fill="#2A2F36"/>')
    g.append(f'<rect x="-5" y="-5" width="{PW+10}" height="{PH+10}" rx="48" fill="#000"/>')
    g.append(f'<rect x="0" y="0" width="{PW}" height="{PH}" rx="44" fill="{BG}"/>')
    # dynamic island
    g.append(f'<rect x="{PW/2-42}" y="14" width="84" height="26" rx="13" fill="#000"/>')
    # status bar
    g.append(t(28, 33, "21:54", 14, TX, "600"))
    g.append(f'<g transform="translate({PW-78} 24)">'
             + "".join(f'<rect x="{i*4.5}" y="{6-i*2}" width="3" height="{4+i*2}" rx="1" fill="{TX}"/>'
                       for i in range(4))
             + f'<rect x="26" y="1" width="20" height="10" rx="3" fill="none" stroke="{TX}" stroke-width="1.3" opacity=".8"/>'
             + f'<rect x="27.6" y="2.6" width="12" height="6.8" rx="1.6" fill="{OK}"/></g>')
    g.append(inner)
    g.append("</g>")
    if label:
        g.append(t(x + PW * scale / 2, y + (PH + 62) * scale, label, 19, DIM, "600", "middle"))
    return "".join(g)


# ── widget: countdown state ────────────────────────────────────
def widget_countdown(x, y, w=334):
    h = 300
    g = [f'<g transform="translate({x} {y})">']
    g.append(rect(0, 0, w, h, 26, CARD, LINE))
    g.append(t(18, 32, "出发倒计时", 12, DIM, "600"))
    # weather cluster
    g.append(t(w - 18, 32, "体感 35°", 11, DIM, "400", "end"))
    g.append(t(w - 70, 33, "30°", 15, TX, "700", "end"))
    g.append(sun_cloud(w - 110, 27, .95))
    g.append(t(w - 138, 32, "金沢市内", 11, DIM, "400", "end"))

    g.append(t(18, 84, "1 小时", 40, ACCENT, "800"))
    g.append(t(18, 110, "08/08（土）15:00  金沢駅 着 → 鼓門", 12, DIM))

    g.append(t(18, 146, "待办", 12, DIM, "600"))
    g.append(t(w - 18, 146, "4 项必办", 12, WARN, "700", "end"))

    todos = [
        "妙立寺（忍者寺）076-241-0888 — 预约 8/11 15:00",
        "山中温泉 菊の湯 0761-78-4026 — 确认 8/12 休业",
        "8/12 返程新幹線 指定席（えきねっと）",
        "租车预约（金沢駅西口）",
    ]
    yy = 172
    for s in todos:
        g.append(f'<circle cx="24" cy="{yy-4}" r="4" fill="{WARN}"/>')
        g.append(t(38, yy, s, 11.5, TX))
        yy += 25
    g.append(t(w - 18, h - 14, "更新 13:46", 9.5, FAINT, "400", "end"))
    g.append("</g>")
    return "".join(g)


# ── widget: during-trip state ──────────────────────────────────
def widget_now(x, y, w=334):
    h = 300
    g = [f'<g transform="translate({x} {y})">']
    g.append(rect(0, 0, w, h, 26, CARD, LINE))
    g.append(t(18, 32, "移动中", 12, ACCENT, "700"))
    g.append(t(66, 32, "08/08", 11, DIM))

    g.append(t(w - 18, 32, "体感 33°", 11, DIM, "400", "end"))
    g.append(t(w - 70, 33, "27°", 15, TX, "700", "end"))
    g.append(sun_cloud(w - 110, 27, .95))
    g.append(t(w - 138, 32, "金沢市内", 11, DIM, "400", "end"))

    g.append(pin(26, 62, ACCENT, .95))
    g.append(t(40, 68, "浅野川大橋 散歩 or 回酒店休息", 17, TX, "700"))
    g.append(t(18, 92, "20:00–20:40", 12, ACCENT, "700"))
    g.append(t(112, 92, "已结束", 11, DIM))

    hours = [("21時", "27°", "43%"), ("22時", "26°", "28%"), ("23時", "26°", "16%"),
             ("00時", "26°", "8%"), ("01時", "26°", "5%")]
    hx = 18
    for hh, tt, pp in hours:
        g.append(rect(hx, 104, 58, 74, 12, CARD2))
        g.append(t(hx + 29, 120, hh, 10, FAINT, "400", "middle"))
        g.append(sun_cloud(hx + 29, 136, .72))
        g.append(t(hx + 29, 160, tt, 14, TX, "700", "middle"))
        g.append(t(hx + 29, 173, pp, 9.5, NEXT, "400", "middle"))
        hx += 62

    g.append(f'<line x1="18" y1="196" x2="{w-18}" y2="196" stroke="{LINE}" stroke-width="1"/>')
    g.append(arrow_up(26, 218, DIM))
    g.append(t(40, 222, "18:30", 12, DIM, "700"))
    g.append(t(84, 222, "晩ごはん — 高砂（おでん）", 12.5, TX))

    g.append(arrow_down(26, 250, NEXT))
    g.append(t(40, 254, "08:30", 12, NEXT, "700"))
    g.append(t(84, 254, "11h33m后", 10.5, FAINT))
    g.append(t(140, 254, "金沢駅西口 取车 → 出発", 12.5, TX))

    g.append(t(w - 18, h - 14, "更新 20:56", 9.5, FAINT, "400", "end"))
    g.append("</g>")
    return "".join(g)


# ── web app screen ─────────────────────────────────────────────
def web_app():
    g = []
    W = PW
    g.append(t(24, 92, "21:54", 27, TX, "700"))
    g.append(t(112, 92, "8月7日（金）", 13, DIM))
    g.append(rect(W - 148, 70, 124, 30, 9, CARD))
    g.append(t(W - 118, 90, "A 全程车", 12, DIM, "600", "middle"))
    g.append(rect(W - 88, 73, 61, 24, 8, ACCENT))
    g.append(t(W - 57, 90, "B 2天车", 12, "#fff", "700", "middle"))

    tabs = [("现在", True), ("全程", False), ("清单", False), ("吃饭", False), ("交通", False)]
    tx = 24
    for name, on in tabs:
        wdt = 62
        g.append(rect(tx, 112, wdt, 32, 16, TX if on else CARD, None if on else LINE))
        g.append(t(tx + wdt / 2, 133, name, 13, BG if on else DIM, "600", "middle"))
        tx += wdt + 8

    # countdown card
    g.append(rect(24, 162, W - 48, 148, 18, CARD, ACCENT, 1.5))
    g.append(t(40, 188, "出发倒计时", 11.5, DIM, "600"))
    g.append(t(40, 232, "17 小时", 34, TX, "800"))
    g.append(t(40, 256, "8月8日(土) 15:00 · 金沢駅 着 → 鼓門", 12, DIM))
    g.append(rect(40, 270, W - 80, 30, 10, ACCENT))
    g.append(t(W / 2, 290, "打开行前清单", 13.5, "#fff", "700", "middle"))

    # weather line
    g.append(f'<circle cx="30" cy="332" r="4" fill="{OK}"/>')
    g.append(sun_cloud(48, 331, .8))
    g.append(t(64, 336, "晴时多云 · 金沢市内 · 26° / 33°", 12.5, DIM))

    # weather grid
    g.append(rect(24, 350, W - 48, 78, 16, CARD))
    cells = [("27", "°", "气温", TX), ("34", "°", "体感", TX), ("0.0", "", "UV 低", OK), ("93", "%", "湿度", TX)]
    cw = (W - 48) / 4
    for i, (v, u, k, col) in enumerate(cells):
        cx = 24 + cw * i + cw / 2
        if i:
            g.append(f'<line x1="{24+cw*i}" y1="358" x2="{24+cw*i}" y2="420" stroke="{LINE}" stroke-width="1"/>')
        g.append(t(cx, 390, v + u, 21, col, "700", "middle"))
        g.append(t(cx, 410, k, 11, DIM, "400", "middle"))

    # hourly
    hx = 24
    for hh, tt, pp in [("22時", "27°", "48%"), ("23時", "27°", "35%"), ("00時", "27°", "27%"),
                       ("01時", "26°", "26%"), ("02時", "26°", "28%")]:
        g.append(rect(hx, 440, 62, 84, 13, CARD))
        g.append(t(hx + 31, 458, hh, 10.5, FAINT, "400", "middle"))
        g.append(sun_cloud(hx + 31, 478, .8))
        g.append(t(hx + 31, 504, tt, 15, TX, "700", "middle"))
        g.append(t(hx + 31, 518, pp, 10.5, NEXT, "400", "middle"))
        hx += 68

    # todo card
    g.append(t(24, 556, "今天必须做完", 12, DIM, "600"))
    yy = 572
    for s in ["妙立寺（忍者寺）076-241-0888 — 预约 8/11 15:00",
              "山中温泉 菊の湯 0761-78-4026 — 确认 8/12（水）",
              "8/12 返程新幹線 指定席（えきねっと）"]:
        g.append(rect(24, yy, W - 48, 46, 12, "#1E1418", "#4A2226"))
        g.append(f'<circle cx="46" cy="{yy+23}" r="6" fill="{WARN}"/>')
        g.append(t(62, yy + 27, s, 11.5, TX))
        yy += 54
    return "".join(g)


def svg(w, h, body, bg=BG):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" '
            f'viewBox="0 0 {w} {h}"><rect width="{w}" height="{h}" fill="{bg}"/>{body}</svg>')


def write(name, s, w, h, scale=2):
    path = os.path.join(OUT, name)
    cairosvg.svg2png(bytestring=s.encode(), write_to=path, output_width=w * scale, output_height=h * scale)
    print(f"  ✓ {name}  {w*scale}×{h*scale}")


# ═══════════════════════ compose ═══════════════════════
def main():
    print("generating mockups…")

    # 1 — hero banner (GitHub README)
    W, H = 1600, 900
    body = []
    body.append(f'<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
                f'<stop offset="0" stop-color="#12171E"/><stop offset="1" stop-color="#0B0E12"/>'
                f'</linearGradient></defs><rect width="{W}" height="{H}" fill="url(#g)"/>')
    body.append(t(80, 190, "Trip Widget Kit", 62, TX, "800"))
    body.append(t(82, 240, "把旅行计划变成锁屏上一眼就懂的东西", 24, DIM))
    body.append(t(82, 282, "One JSON file → an iOS widget + an offline web app", 19, FAINT))
    chips = ["no API key", "no dependencies", "no build step", "works offline"]
    cx = 82
    for c in chips:
        wdt = 22 + len(c) * 9.6
        body.append(rect(cx, 316, wdt, 36, 18, CARD, LINE))
        body.append(t(cx + wdt / 2, 340, c, 15, DIM, "600", "middle"))
        cx += wdt + 12
    body.append(f'<g transform="translate(80 470) scale(1.05)">{widget_countdown(0, 0)}</g>')
    body.append(f'<g transform="translate(456 470) scale(1.05)">{widget_now(0, 0)}</g>')
    body.append(phone(web_app(), None, 1090, 92, .88))
    write("hero.png", svg(W, H, "".join(body)), W, H, 1)

    # 2 — the two widget states, side by side
    W, H = 1400, 460
    body = [t(60, 62, "同一个小组件，三种状态自动切换", 30, TX, "700"),
            t(60, 96, "出发前是倒计时；行程中是「现在 / 上一步 / 下一步」；结束后是一句 おつかれさま。", 16, DIM),
            f'<g transform="translate(60 130)">{widget_countdown(0, 0)}</g>',
            f'<g transform="translate(430 130)">{widget_now(0, 0)}</g>',
            f'<g transform="translate(800 130)">{rect(0, 0, 334, 300, 26, CARD, LINE)}'
            + t(28, 150, "おつかれさまでした", 26, TX, "700")
            + t(28, 180, "金沢・富山・白川郷 お盆5日", 14, DIM) + '</g>',
            t(227, 462, "出发前 · 倒计时 + 待办", 15, FAINT, "600", "middle"),
            t(597, 462, "行程中 · 现在 / 前后 / 天气", 15, FAINT, "600", "middle"),
            t(967, 462, "结束后", 15, FAINT, "600", "middle")]
    write("widget-states.png", svg(W, H, "".join(body)), W, H, 2)

    # 3 — phone on home screen
    W, H = 560, 980
    inner = (widget_now(28, 92, 334)
             + rect(28, 412, 334, 132, 26, CARD, LINE)
             + t(46, 444, "UR 空室監視", 12, DIM, "600")
             + t(344, 444, "夜間監視", 11, ACCENT, "600", "end")
             + t(46, 486, "1", 26, WARN, "800") + t(66, 486, "件 空室", 12, DIM)
             + t(344, 486, "138,900 円", 17, TX, "700", "end")
             + rect(28, 700, 334, 44, 22, CARD2)
             + t(195, 728, "搜索", 14, DIM, "400", "middle"))
    body = [phone(inner, None, 85, 40, 1.0)]
    write("phone-home.png", svg(W, H, "".join(body), "#15181D"), W, H, 2)

    # 4 — xiaohongshu cover 3:4
    W, H = 1080, 1440
    body = [f'<defs><linearGradient id="c" x1="0" y1="0" x2="0.4" y2="1">'
            f'<stop offset="0" stop-color="#161C25"/><stop offset="1" stop-color="#0A0D11"/></linearGradient></defs>'
            f'<rect width="{W}" height="{H}" fill="url(#c)"/>']
    body.append(rect(72, 96, 250, 46, 23, "#2A1A10", ACCENT, 1.5))
    body.append(t(197, 127, "AI 实用主义", 21, ACCENT, "700", "middle"))
    body.append(t(72, 232, "我把 5 天行程", 62, TX, "800"))
    body.append(t(72, 312, "做成了桌面小组件", 62, ACCENT, "800"))
    body.append(t(74, 372, "解锁手机就知道：现在干嘛、下一步几点、", 24, DIM))
    body.append(t(74, 410, "当地几度、要不要带伞", 24, DIM))
    body.append(f'<g transform="translate(89 505) scale(2.7)">{widget_now(0, 0)}</g>')
    body.append(rect(89, 1330, 902, 2, 1, LINE))
    body.append(t(540, 1392, "Scriptable · 开源可复用 · 附完整 prompt", 26, FAINT, "600", "middle"))
    write("cover-xhs.png", svg(W, H, "".join(body)), W, H, 1)

    # 5 — how it works diagram
    W, H = 1400, 420
    body = [t(60, 66, "整套东西只有一个数据源", 30, TX, "700"),
            t(60, 100, "trip.json 是唯一真相。组件和网页都只读它，没有任何行程内容写死在代码里。", 16, DIM)]
    boxes = [("你的行程", "备忘录 / 文档 / 截图", DIM),
             ("AI + skill", "解析 · 补全 · 休业日审计", ACCENT),
             ("trip.json", "结构化 · 可校验", OK),
             ("小组件 + 网页", "自动定位到当前时间", NEXT)]
    bx = 60
    for i, (title, sub, col) in enumerate(boxes):
        bw = 290
        body.append(rect(bx, 150, bw, 130, 20, CARD, col if i else LINE, 1.5))
        body.append(t(bx + bw / 2, 205, title, 24, TX, "700", "middle"))
        body.append(t(bx + bw / 2, 236, sub, 14, DIM, "400", "middle"))
        if i < 3:
            body.append(f'<path d="M{bx+bw+14},215 L{bx+bw+38},215" stroke="{FAINT}" stroke-width="2.5" stroke-linecap="round"/>')
            body.append(f'<path d="M{bx+bw+32},209 L{bx+bw+40},215 L{bx+bw+32},221" fill="none" stroke="{FAINT}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>')
        bx += bw + 52
    body.append(t(60, 340, "换一趟旅行 = 换一个 JSON。代码一行都不用动。", 18, FAINT, "600"))
    write("how-it-works.png", svg(W, H, "".join(body)), W, H, 2)

    print(f"\ndone → {os.path.normpath(OUT)}")


if __name__ == "__main__":
    main()

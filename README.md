<div align="center">

# Trip Widget Kit

**把旅行计划变成锁屏上一眼就懂的东西**

一个 JSON 文件 → iOS 桌面小组件 + 离线网页。<br>
免 API key，无依赖，无构建步骤。

[English](README.en.md) · [日本語](README.ja.md) · 简体中文

<img src="xiaohongshu/assets/hero.png" width="720" alt="Trip Widget Kit">

</div>

---

## 这是什么

旅行时最没用的东西，是一份需要你打开、滑动、查找的行程文档。

这个 kit 把行程变成**不需要打开的东西**：解锁手机的瞬间就知道现在该干嘛、下一步几点、还有多久、当地此刻多少度、会不会下雨。点一下就跳地图。

- 🕐 **按当前时间自动定位** — 上一步 / 正在进行 / 下一步，出发前自动变成倒计时
- 🌤 **天气跟着行程走** — 今天在白川乡就查白川乡，不是你家的天气。含体感温度、UV、逐时降水概率
- 🗺 **一键跳地图** — Google Maps / Apple Maps 都能开
- 📋 **行前清单** — 必须打电话预约的事项在倒计时阶段一直顶在最上面
- 🔀 **方案切换** — 「全程租车」和「只租两天」是两条不同的行程，一个开关切换
- ✈️ **离线可用** — 数据内嵌进 HTML，飞机上也能看

---

## 60 秒跑起来

```bash
git clone https://github.com/fsitao/trip-widget-kit.git
cd trip-widget-kit
npm install
npm test          # 30 个测试，应该全绿
npm run serve     # → http://localhost:8080
```

打开浏览器就能看到示例行程（金泽 · 富山 · 白川乡 5 天）在跑。

**装到手机上**：见 [docs/SETUP.md](docs/SETUP.md)（给非程序员写的，大约 10 分钟）。

---

## 换成你自己的行程

只需要动一个文件。

```bash
cp data/example-kanazawa-obon-2026.json data/my-trip.json
# 编辑 data/my-trip.json
npm run test:schema                       # 校验格式
node scripts/build.mjs data/my-trip.json  # → dist/index.html，单文件、自包含
```

最小可用的行程长这样：

```jsonc
{
  "meta": {
    "id": "tokyo-weekend",
    "title": "东京周末",
    "timezone": "Asia/Tokyo",     // 目的地时区，不是你家的
    "startDate": "2026-09-12",
    "endDate": "2026-09-13"
  },
  "days": [{
    "date": "2026-09-12",
    "base": "涩谷",
    "geo": { "lat": 35.6595, "lon": 139.7005 },   // 只用来查天气
    "items": [{
      "start": "10:00", "end": "11:30",
      "title": "teamLab Borderless",
      "kind": "sight",
      "map": "teamLab Borderless 麻布台ヒルズ 東京",  // 检索串，不是坐标
      "durationMin": 90,
      "booking": "required",
      "warn": "完全预约制，当天买不到票",
      "highlights": ["提前买最早一场，10 点前人最少"]
    }]
  }]
}
```

完整字段说明：[skill/references/trip-schema.md](skill/references/trip-schema.md)

---

## 让 AI 帮你写这个 JSON

仓库里带了一个 **skill**（[`skill/SKILL.md`](skill/SKILL.md)）。把它交给 Claude / Cursor / 任何能读文件的 AI，然后说：

> 这是我的行程（贴上你的备忘录 / 文档 / 截图），按 trip-widget-kit 的 skill 生成 trip.json

skill 里写死了一套流程，其中最值钱的是 **休业日审计**：

> 检查行程日期 × 星期 × 已知休业规则。周一闭馆、公众假日、以及「定休日遇祝日顺延到次日」这种规则——最后一条最阴，几乎没有攻略会写。

真实案例：某次行程 8/11 是山の日（公众假日）**同时**是当月第 2 个周二。一家共同浴场的规则是「第 2・4 周二休，遇祝日顺延次日」，所以它实际上**周三 8/12 休业**——正好是行程安排去泡汤的那天。任何点评网站都不会直接告诉你这件事，只有跑一遍审计才能发现。

---

## 项目结构

```
data/
  trip.schema.json              JSON Schema（draft-07）——契约
  example-kanazawa-obon-2026.json   一份完整的真实行程，5 天 50 项
widget/
  trip-widget.js                Scriptable 小组件，单文件无依赖
web/
  index.html                    配套网页，单文件无依赖
skill/
  SKILL.md                      可复用的 AI skill
  references/                   schema / Scriptable / 天气 API 三份参考
scripts/
  build.mjs                     把 JSON 内嵌进 HTML → 单文件
  serve.mjs                     本地预览用的零依赖静态服务器
test/
  schema.test.mjs               校验 data/ 下所有行程
  timeline.test.mjs             排程逻辑（时区、变体、上一步/下一步）
  render.test.mjs               jsdom 里跑一遍网页，六个标签页 + 三个时间点
docs/
  SETUP.md                      手把手安装（非程序员向）
```

---

## 设计上的几个决定

**行程数据不在运行时解析。** 早期版本试过让组件每次去读 Apple Notes 并用正则抽时间和地点——第一次改排版就碎了。行程是固定数据，解析一次、产出干净 JSON 就够了。

**`map` 用检索串而不是经纬度。** `"妙立寺 忍者寺 金沢市 石川県"` 比一对坐标好：店搬家了还能找到，会渲染成带营业时间和评论的地点卡，而且同一个串在 Google Maps 和 Apple Maps 里都能用。

**`geo` 挂在「天」上而不是「项」上。** 它只服务于天气查询，而天气在一座城市内不会变。只有当某一项确实远离当天基地（山口、离岛、跨县）时才单独覆盖。

**天气用 Open-Meteo。** 免费、免注册、无 key、带 UV 指数。免 key 这一点比精度更重要——别人 clone 下来就能跑，不需要先去注册账号。

**wall-clock 时间。** 文件里所有时间都是目的地当地的墙上时间，不带时区偏移。两端都用 `Intl.DateTimeFormat` 把「现在」转到目的地时区再比较。无夏令时地区完全精确；跨夏令时切换时倒计时可能差一小时，对旅行组件可以接受。

---

## 需要什么

- **iPhone 小组件**：[Scriptable](https://scriptable.app/)（免费，App Store）
- **网页**：任何浏览器。想放到网上：Cloudflare Pages / GitHub Pages / Netlify 拖一个文件就行
- **开发**：Node 18+（只在跑测试和 build 时需要）

---

## 通过 GitHub Actions 构建 Android APK

1. Fork 本仓库到自己的 GitHub 账号。
2. 在自己的 fork 中修改 `web/trip.json`，并提交到默认分支。
3. 打开 fork 的 **Actions** 页面；如果 GitHub 提示 Actions 尚未启用，先点击启用。
4. 选择 **Build Android APK**，点击 **Run workflow** 并确认运行。
5. 构建完成后打开该次运行，在 **Artifacts** 中下载 `trip-widget-debug-apk`。
6. 解压 artifact，得到 `app-debug.apk`。

---

## License

MIT © fsitao

示例行程数据（金泽）也一并 MIT 授权，可以随便拿去改。

# 安装指南 / Setup

给非程序员写的。全程约 10 分钟，不需要写代码。<br>
*Written for non-developers. ~10 minutes, no coding.*

---

## 你会得到什么

1. **iPhone 桌面小组件** — 解锁就能看到「现在该干嘛 / 下一步 / 天气」
2. **一个网页** — 点小组件跳过去，里面是完整行程、清单、吃饭、交通、短语

两者读同一份 `trip.json`。

---

## Part 1 · 准备行程数据

### 方式 A：让 AI 生成（推荐）

把 [`skill/SKILL.md`](../skill/SKILL.md) 和 [`skill/references/trip-schema.md`](../skill/references/trip-schema.md) 交给 Claude / Cursor / ChatGPT，然后说：

> 这是我的行程：<贴上你的备忘录 / 文档 / 截图>
> 按 trip-widget-kit 的 skill 生成 trip.json，记得跑休业日审计。

拿到 JSON，存成 `my-trip.json`。

### 方式 B：手改示例

复制 `data/example-kanazawa-obon-2026.json`，把内容换成你的。字段说明见 [trip-schema.md](../skill/references/trip-schema.md)。

### 校验（可选，但建议）

```bash
npm install
npm run test:schema
```

---

## Part 2 · 网页

### 生成单文件

```bash
node scripts/build.mjs data/my-trip.json
```

得到 `dist/index.html` —— 一个文件，数据已内嵌，双击就能开，**离线可用**。

### 放到网上（可选，但强烈建议）

小组件点击后要跳转，需要一个网址。任选其一，都免费：

| 平台 | 怎么做 |
|---|---|
| **Cloudflare Pages** | [pages.dev](https://pages.dev) → Create → Upload assets → 把 `dist` 文件夹拖进去 |
| **GitHub Pages** | 仓库 Settings → Pages → 选分支 → 把 `index.html` 放仓库根目录 |
| **Netlify Drop** | [app.netlify.com/drop](https://app.netlify.com/drop) → 拖 `dist` 文件夹 |

拿到网址（形如 `https://xxxx.pages.dev`），填回 `my-trip.json`：

```jsonc
"meta": { "webUrl": "https://xxxx.pages.dev" }
```

然后重新 `node scripts/build.mjs data/my-trip.json`。

> **不想弄网站也行**：把 `dist/index.html` AirDrop 到手机，用 Safari 打开 → 分享 → 「添加到主屏幕」。就有一个离线可用的图标了。

---

## Part 3 · iPhone 小组件

### 1. 装 Scriptable

App Store 搜 **Scriptable**（免费）。

### 2. 加入脚本

打开 Scriptable → 右上角 **+** → 把 [`widget/trip-widget.js`](../widget/trip-widget.js) 的全部内容粘进去 → 左上角改名为 `Trip`。

### 3. 让脚本找到你的行程

**方式 A（推荐）· 用网址**

把 `my-trip.json` 也传到你的 Pages 站点（和 index.html 放一起），然后在脚本顶部填：

```js
const CONFIG = {
  tripUrl: "https://xxxx.pages.dev/trip.json",
```

好处：以后改行程只要重新上传 JSON，手机上自动更新，不用碰脚本。

**方式 B · 用文件**

把 `my-trip.json` 改名为 `trip.json`，放进 iCloud Drive 的 **Scriptable** 文件夹（和脚本同级）。`tripUrl` 留空即可。

### 4. 放上桌面

1. 长按主屏幕空白处 → 左上角 **+**
2. 搜索 **Scriptable** → 选 **中号（Medium）** → 添加
3. 长按刚加的小组件 → **编辑小组件**
4. **Script** 选 `Trip`
5. **When Interacting** 选 `Run Script`

搞定。

> **一个脚本管多个行程**：在「编辑小组件」的 **Parameter** 里填另一份 JSON 的网址，这个小组件就会显示那份行程。可以在不同主屏页各放一个。

---

## 三种尺寸

| 尺寸 | 显示内容 |
|---|---|
| 小 Small | 状态 + 当前项 + 下一步 |
| **中 Medium**（推荐） | 头部天气 + 当前项 + 逐时预报条 + 上一步/下一步 |
| 大 Large | 中号的全部 + 下一步的看点、交通、注意事项 |

---

## 常见问题

**小组件一片空白**
先在 Scriptable 里点运行，错误信息会带行号。桌面上失败只会显示空白方块。

**显示「找不到 trip.json」**
`tripUrl` 拼错，或者文件没放进 Scriptable 的 iCloud 文件夹。注意是 Scriptable 自己的文件夹，不是 iCloud Drive 根目录。

**天气不显示**
检查这一天的 `geo` 有没有填。没有 `geo` 就不查天气（这是有意的——总比显示错误城市的天气好）。

**时间对不上**
`meta.timezone` 要填**目的地**的时区。人在东京、行程在巴黎，就写 `Europe/Paris`。

**改了 JSON 但小组件没变**
iOS 自己决定刷新频率（通常 15–60 分钟）。想立刻看到：长按 → 编辑小组件 → 随便改一下再改回来，会强制刷新。

**行程结束后显示什么**
`meta.finishedMessage`，默认「おつかれさまでした」。

---

## 数据与隐私

- 行程数据只存在你自己的文件和你自己的托管里
- 天气请求直连 Open-Meteo，只发送**当天基地的经纬度**（精确到城市级），不发送行程内容
- 网页的勾选状态存在浏览器 `localStorage`，不上传
- 没有分析、没有追踪、没有第三方脚本

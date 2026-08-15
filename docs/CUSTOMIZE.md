# 定制 / Customize

## 换配色

小组件在 `widget/trip-widget.js` 顶部：

```js
theme: {
  bg: "#0E1116", card: "#161B22", text: "#F2F4F7",
  dim: "#8B949E", faint: "#5A6472",
  accent: "#FF8A3D",   // 当前项 / 倒计时
  next: "#4FA3FF",     // 下一步 / 降水概率
  warn: "#FF5C5C", ok: "#3FB950"
}
```

网页在 `web/index.html` 的 `:root` 里，变量名一一对应。网页已经带了 `prefers-color-scheme: light` 的浅色配色。

## 换语言

界面文案目前是中文硬编码在两个文件里。要改成日语或英语，搜索这些字符串：

| 中文 | 位置 |
|---|---|
| 出发倒计时 / 进行中 / 移动中 / 行程结束 | 两个文件 |
| 上一步 / 下一步 / 今天剩下的 | `web/index.html` |
| 气温 / 体感 / 湿度 | 两个文件 |
| 现在 / 全程 / 清单 / 吃饭 / 交通 / 短语 | `web/index.html` 的 `TABS` |

`meta.lang` 字段目前只是元数据，没有驱动 UI 切换 —— 这是个很好的第一个 PR。

## 加标签页

在 `web/index.html`：

```js
const TABS = [
  { id: "now", label: "现在" },
  ...
  { id: "shop", label: "购物" }   // ← 新增
];
```

然后在 `render()` 的分支里加一条。想按 `kind` 过滤的话，直接复用现成的：

```js
: TAB === "shop" ? viewKind(["shop"], "没有购物安排")
```

## 加字段

1. 在 `data/trip.schema.json` 里定义（记得 `additionalProperties: false` 会拒绝未声明字段）
2. `npm run test:schema` 确认通过
3. 在 `itemHTML()`（网页）和 `renderNow()`（组件）里渲染

## 换天气源

两端各有一个函数：`loadWeather()`（组件）、`weather()`（网页）。返回同样的 `current` / `hourly` / `daily` 结构即可，其余代码不用动。

## 组件尺寸的现实

中号大约只能放 6–7 行短文本，且**不会滚动**，超出的部分会被静默裁掉。加内容前先在 Scriptable 里 `presentMedium()` 预览。

## 跑测试

```bash
npm test              # 全部
npm run test:schema   # 只校验数据
npm run test:logic    # 只测排程逻辑
npm run test:render   # 只测网页渲染
```

改了排程或渲染逻辑，先跑一遍再提交。

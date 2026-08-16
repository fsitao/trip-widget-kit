<div align="center">

# Trip Widget Kit

**旅程を、開かなくても分かるものに**

JSON 一つ → iOS ホーム画面ウィジェット + オフライン Web アプリ。<br>
APIキー不要、依存ゼロ、ビルド不要。

日本語 · [简体中文](README.md) · [English](README.en.md)

<img src="xiaohongshu/assets/hero.png" width="720" alt="Trip Widget Kit">

</div>

---

## これは何か

旅先で一番役に立たないのは、**開いて・スクロールして・探さないと読めない旅程表**です。

このキットは旅程を「開かなくていいもの」に変えます。ロックを解除した瞬間に、今なにをする時間か、次は何時か、あと何分あるか、**今いる場所**の気温は何度で雨が降りそうか、が分かる。タップすれば地図が開く。

- 🕐 **時刻で自動的に解決** — 前 / 現在 / 次。出発前は自動でカウントダウンに切り替わる
- 🌤 **天気が旅程に追従** — 白川郷の日は白川郷の天気。体感温度・UV指数・時間別降水確率つき
- 🗺 **ワンタップで地図** — Google マップでも Apple マップでも開く
- 📋 **出発前チェックリスト** — 電話予約が要るものはカウントダウン中ずっと最上部に固定
- 🔀 **プラン切替** — 「全日レンタカー」と「2日だけ」は別の旅程。トグル一つで切り替え
- ✈️ **オフライン対応** — データを HTML に埋め込むので機内でも見られる

---

## 60秒で動かす

```bash
git clone https://github.com/fsitao/trip-widget-kit.git
cd trip-widget-kit
npm install
npm test          # 30 テスト、全部緑になるはず
npm run serve     # → http://localhost:8080
```

同梱のサンプル（金沢・富山・白川郷 5日間の実際の旅程）が動きます。

**iPhone に入れる**：[docs/SETUP.md](docs/SETUP.md) を参照（非エンジニア向け・10分程度）。

---

## 自分の旅程に差し替える

変えるのは 1 ファイルだけです。

```bash
cp data/example-kanazawa-obon-2026.json data/my-trip.json
# data/my-trip.json を編集
npm run test:schema                       # バリデーション
node scripts/build.mjs data/my-trip.json  # → dist/index.html（単一ファイル）
```

最小構成：

```jsonc
{
  "meta": {
    "id": "tokyo-weekend",
    "title": "東京週末",
    "timezone": "Asia/Tokyo",     // 目的地のタイムゾーン（自宅ではない）
    "startDate": "2026-09-12",
    "endDate": "2026-09-13"
  },
  "days": [{
    "date": "2026-09-12",
    "base": "渋谷",
    "geo": { "lat": 35.6595, "lon": 139.7005 },   // 天気取得用のみ
    "items": [{
      "start": "10:00", "end": "11:30",
      "title": "teamLab Borderless",
      "kind": "sight",
      "map": "teamLab Borderless 麻布台ヒルズ 東京",  // 座標ではなく検索文字列
      "durationMin": 90,
      "booking": "required",
      "warn": "完全日時指定制。当日券なし",
      "highlights": ["最速枠を予約。10時前は本当に空いている"]
    }]
  }]
}
```

全フィールドの説明：[skill/references/trip-schema.md](skill/references/trip-schema.md)

---

## AI に JSON を書かせる

このリポジトリには **skill**（[`skill/SKILL.md`](skill/SKILL.md)）が同梱されています。Claude / Cursor など、ファイルを読めるエージェントに渡してこう言うだけです：

> これが私の旅程です（メモ／ドキュメント／スクショを貼る）。trip-widget-kit の skill に従って trip.json を作って

skill には手順が固定されています。中でも効くのが **休業日監査** です：

> 旅行日 × 曜日 × 既知の休業ルールを突き合わせる。月曜休館、祝日、そして「定休日が祝日の場合は翌日休み」ルール。最後のものが一番厄介で、ガイドサイトはまず書いてくれません。

実例：ある旅程で 8/11 は山の日（祝日）であり、**同時にその月の第2火曜**でした。ある共同浴場の定休日は「第2・4火曜（祝日の場合は翌日）」。つまり実際には **8/12（水）が休み** ——まさに旅程がそこへ行く日でした。どの掲載サイトも直接は書いていません。監査を回して初めて出てきます。

---

## 構成

```
data/
  trip.schema.json                  JSON Schema（draft-07）— 契約
  example-kanazawa-obon-2026.json   実際の旅程データ：5日間・50項目
widget/
  trip-widget.js                    Scriptable ウィジェット（単一ファイル・依存なし）
web/
  index.html                        付属 Web アプリ（単一ファイル・依存なし）
skill/
  SKILL.md                          再利用可能な AI skill
  references/                       schema / Scriptable / 天気API の 3 本
scripts/
  build.mjs                         JSON を HTML に埋め込んで単一ファイル化
  serve.mjs                         依存ゼロのローカルサーバー
test/
  schema.test.mjs                   data/ 配下の全旅程を検証
  timeline.test.mjs                 スケジューリング（TZ・バリアント・前後判定）
  render.test.mjs                   jsdom で 6 タブ × 3 時点をレンダリング
docs/
  SETUP.md                          非エンジニア向けインストール手順
```

---

## 設計上の判断

**旅程は実行時にパースしない。** 初期版はウィジェットが毎回 Apple メモを読んで正規表現で時刻と地名を抜いていました。箇条書きの体裁を一度変えた時点で壊れました。旅程は固定データです。一度だけ変換して、きれいな JSON を吐けば十分です。

**`map` は座標ではなく検索文字列。** `"妙立寺 忍者寺 金沢市 石川県"` の方が優れています。店が移転しても見つかり、営業時間とレビュー付きの場所カードとして描画され、同じ文字列が Google マップでも Apple マップでも通ります。

**`geo` は「日」に持たせる。** 天気取得にしか使わず、天気は市内で変わりません。山中の峠や離島など、その日の拠点から本当に離れている項目だけ個別に上書きします。

**天気は Open-Meteo。** 無料・登録不要・キー不要・UV指数つき。キー不要という点が精度より重要です。clone した人がアカウント登録なしで即動かせます。

**時刻はすべて現地の壁時計時間。** オフセットは書きません。両方のレンダラーが `Intl.DateTimeFormat` で「今」を目的地のタイムゾーンに変換してから比較します。夏時間のない地域では完全に正確。夏時間の切替をまたぐとカウントダウンが1時間ずれ得ますが、旅行用途では許容範囲です。

---

## 必要なもの

- **iPhone ウィジェット**：[Scriptable](https://scriptable.app/)（無料・App Store）
- **Web アプリ**：任意のブラウザ。公開するなら Cloudflare Pages / GitHub Pages / Netlify にファイル 1 つ置くだけ
- **開発**：Node 18+（テストとビルド時のみ）

---

## GitHub Actions で Android APK をビルドする

1. このリポジトリを自分の GitHub アカウントへ Fork します。
2. 自分の Fork で `web/trip.json` を編集し、デフォルトブランチへコミットします。
3. Fork の **Actions** タブを開きます。GitHub から Actions の有効化を求められた場合は、先に有効化してください。
4. **Build Android APK** を選び、**Run workflow** をクリックして実行を確定します。
5. 実行完了後、その実行結果を開き、**Artifacts** から `trip-widget-debug-apk` をダウンロードします。
6. Artifact を展開すると、インストールおよびテスト用の `app-debug.apk` が得られます。

---

## ライセンス

MIT © fsitao

サンプル旅程データも MIT です。自由に fork して中身を入れ替えてください。

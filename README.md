# 自由の刑

いまこの瞬間にできることを、一つだけ命令するアプリ。従うたびに、画面の鉄格子が曲がる。

iPhone、Android、ウェブの三つで同じコードが動きます。サーバーはなく、記録は端末の中だけに残ります。

## 動かす

```bash
npm ci
npm run dev
```

| 命令 | すること |
|---|---|
| `npm run build` | 型の検査と、`dist/` への書き出し |
| `npm test` | 命令データと抽選の検査 |
| `npm run test:e2e` | 画面を通した検査（先に build が必要） |
| `npm run release:check` | 公開前の空欄と版番号の検査 |
| `node scripts/smoke-android.mjs` | つないだAndroid端末で、APKを最初から操作して確かめる |
| `node scripts/store.mjs` | ストア用の画像を作る |
| `node scripts/icons.mjs` | アイコンと起動画面を作る |

## 中身

| 場所 | 役割 |
|---|---|
| `src/content/` | 命令、理論、特別刑。**文面はここだけを直す** |
| `src/engine.ts` | 抽選、鉄格子、出所、日替わり。画面に依存しない |
| `src/platform/` | センサー、音、通知、保存、共有 |
| `src/ui/` | 画面 |
| `android/` `ios/` | Capacitor のアプリ本体 |
| `store/` | 掲載文と画像 |
| `docs/公開手順.md` | 販売までに残っている作業 |

### 命令を足すとき

`src/content/orders.ts` に一行足します。外で行う、声を出す、体に負荷がある、といった条件を必ず付けてください。`npm test` が、理論の付け忘れ、書体にない字、条件の抜けを見つけます。新しい漢字が増えたら `scripts/fonts.py` で書体を作り直します。

### 差戻審

書く命令に `later(例, いつ, 要領)` を使うと、書いた約束がその日に本人へ令状として戻ります。約束の本文は元の記録だけが持ち、`State.remands` には事件番号と期日しか入れません。記録を消せば差戻しも消えます。通知と共有画像に、本人の言葉は出しません。

## 使っている書体

Zen Old Mincho、Zen Kaku Gothic New（SIL Open Font License 1.1）。使う字だけに絞って同梱しています。ライセンス全文は `src/fonts/OFL.txt`。

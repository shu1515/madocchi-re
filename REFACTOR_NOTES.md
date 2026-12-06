# 運用メモ（リファクタ後の構成）

2026-12-07 のリファクタで、単一HTML手書き運用から「ソース分割＋ビルドで単一HTML生成」に移行した。
ルール本体は `~/CODING_RULES.md`（リポジトリ外、ユーザーのコーディングルール）。
見た目・振る舞いは変更なし。バージョン表示は v24 のまま。

## 構成

- `src/template.html` — HTML構造。`<style>` 内と本体 `<script>` 内はプレースホルダ（`/*__CSS__*/` / `/*__MAIN__*/`）
- `src/css/main.css` — 本体のスタイル全量（結合順は build.mjs の CSS_FILES が正）
- `src/js/` — 本体スクリプトを機能別に分割したフラグメント群。全体で1つの IIFE を構成する（core.js が開き、main.js が閉じる）ため、**結合順（build.mjs の JS_FILES）を変えないこと**
  - core（親ドメイン収集・定数・単一 state）/ storage（永続データ集約）/ windows（窓の生成）/ player（Twitchプレイヤー生成・音量エンジン）/ layout（配置・スプリッター）/ swap（窓の交換）/ danmaku（弾幕・Twitch IRC）/ favorites（お気に入り）/ toolbar（ツールバー・弾幕設定）/ volume-controls（マスター音量UI）/ theater（ハイパーシアター・キーボード）/ devices（出力デバイス列挙）/ extension（拡張機能ブリッジ＋同梱拡張ファイルの文字列データ）/ main（init）
- `build.mjs` — 依存なしのNodeスクリプト。`node build.mjs` で `index.html` を生成
- `index.html` — 生成物。GitHub Pages の配信物。**手で編集しない**

## 作業手順

1. `src/` 以下を編集する（機能追加・修正はモジュール単位で）
2. `node build.mjs` で `index.html` を再生成
3. `node scripts/smoke.mjs` でスモークテスト（ビルド再現性・構文・主要要素・storage集約チェック）
4. 項目単位で1コミットずつプッシュする（メッセージに `by Muse` を含める）
5. Pages が新版を配信していることをバイトサイズ／ハッシュで確認する

## 注意

- 永続データ（localStorage）は `src/js/storage.js` の `storage` 経由でのみ読み書きする。キーと保存形式（`madocchi-multiviewer:v1` の JSON）は互換維持が前提で、形式を変えるときは移行処理を書く
- 画面状態は既存の単一 `state` オブジェクト（core.js）に寄せてある。新規の状態はここへ足す
- 拡張機能「まどっち音声ブリッジ」のファイル群は extension.js 内の文字列データ（EXT_FILES）が正。拡張側の html/js を編集するときはこの文字列を直す
- 整形は `.prettierrc.json`、静的検査は `eslint.config.js`（`npx eslint src build.mjs scripts`、要ネット接続・未導入時は設定のみ）。既存ソースは生成物のバイト安定を優先し、一括整形はしていない

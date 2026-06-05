# threefortune-mcp

> 東洋占術 3 種（四柱推命・九星気学・紫微斗数 + 三術クロス分析）を Claude から呼び出せるようにする MCP サーバー。生年月日と性別を渡すと、命式やスコアを構造化データで返します。

[![Tech: TypeScript 5](https://img.shields.io/badge/TypeScript-5-3178C6)](https://www.typescriptlang.org/)
[![Tech: MCP SDK](https://img.shields.io/badge/MCP-SDK-1.18-blue)](https://github.com/modelcontextprotocol/typescript-sdk)
[![Tech: Node 20+](https://img.shields.io/badge/Node-20%2B-339933)](https://nodejs.org/)
[![Tests: Vitest](https://img.shields.io/badge/Vitest-2-6E9F18)](https://vitest.dev/)

---

## 目次

- [どんなアプリか](#どんなアプリか)
- [提供している tools](#提供している-tools)
- [使っている技術](#使っている技術)
- [アーキテクチャ](#アーキテクチャ)
- [仕組みの中身](#仕組みの中身)
- [使い方](#使い方)
- [Claude Code への登録](#claude-code-への登録)
- [動作確認 / テスト](#動作確認--テスト)
- [今後の予定](#今後の予定)
- [このリポジトリについて](#このリポジトリについて)

---

## どんなアプリか

**MCP（Model Context Protocol）サーバー** です。Claude（Claude Code 等）に対して、東洋占術 3 種の計算機能を「ツール」として提供します。

- **星読みAI**（[URA-H/hoshi-yomi-ai](https://github.com/URA-H/hoshi-yomi-ai)）の占術ロジック（四柱推命・九星気学・紫微斗数・三術クロス分析）を MCP ツール化
- Claude が生年月日を受け取ったその場で命式を立てて、構造化データで返す

ねらいは、**個人開発したドメイン特化ロジックを Claude から再利用できる形に整える** ことです。星読みAI の Web アプリ単体で完結していた占術機能を、Claude を含む他のクライアントからも呼べる形に展開します。

---

## 提供している tools

| ツール名 | 説明 |
|---|---|
| `hoshiyomi_full_reading` | 四柱推命 / 九星気学 / 紫微斗数 + クロス分析を含む `CombinedFortuneData` を JSON で返す |
| `hoshiyomi_summary` | 同データの要点だけを Markdown でまとめて返す（会話で軽く触れたいとき向け） |
| `hoshiyomi_list_prefectures` | 真太陽時補正に対応している都道府県名の一覧を返す |

すべて必須入力は `birthDate`（YYYY-MM-DD）と `gender`（"male" | "female"）の 2 つ。任意で `birthTime` / `birthLongitude` / `birthPrefecture` を渡せます。

---

## 使っている技術

| カテゴリ | 採用技術 |
|----------|----------|
| 言語 | TypeScript 5 |
| ランタイム | Node.js 20+ |
| MCP SDK | `@modelcontextprotocol/sdk` 1.18 |
| バリデーション | Zod 3 |
| ビルド | esbuild（単一ファイルにバンドル） |
| 開発時実行 | tsx |
| テスト | Vitest 2 |
| 四柱推命 / 旧暦 | lunar-typescript |
| 紫微斗数 | iztro |
| 九星気学 | 自前実装（星読みAI からの移植） |

---

## アーキテクチャ

```
                   ┌───────────────────────┐
                   │  Claude / Claude Code  │
                   └───────────┬───────────┘
                               │ stdio (JSON-RPC)
                   ┌───────────▼───────────┐
                   │  threefortune-mcp         │
                   │                        │
                   │  tools:                │
                   │   - hoshiyomi_full_reading
                   │   - hoshiyomi_summary  │
                   │   - hoshiyomi_list_pre…│
                   └───────────┬───────────┘
                               │ direct import
              ┌────────────────┼─────────────────┐
              ▼                ▼                 ▼
       ┌──────────┐     ┌──────────┐      ┌──────────┐
       │ 四柱推命  │     │ 九星気学  │      │ 紫微斗数  │
       │(lunar-ts)│     │ (自前)    │      │ (iztro)  │
       └──────────┘     └──────────┘      └──────────┘
```

- 通信は **stdio（標準入出力）** のみ。Claude Code 等のクライアントが子プロセスとして起動し、JSON-RPC をやり取りする
- 占術ロジックは星読みAI から `src/fortune/` に **vendor（ベンダリング）** している。両プロジェクトを独立に保ちつつ、同一実装を共有

---

## 仕組みの中身

### 1. 占術ロジックの再利用方針

星読みAI（Next.js アプリ）に実装した占術ロジックを、`src/fortune/` 配下に丸ごと持ち込んでいます。`server-only` のインポートだけ取り除いて、それ以外は無編集。

これは npm パッケージとして切り出すか、git submodule にするか、vendor するかで迷うところですが、**1日で形にする**スコープを優先して vendor を選びました。両プロジェクトでロジックが乖離した場合は、必要な側に都度反映する運用になります。

### 2. MCP tool 設計

3 つのツールは「同じデータを違う粒度で出す」関係になっています:

- `full_reading` — 構造化 JSON 全部。Claude が後続の分析や別ツールに渡したいとき
- `summary` — Markdown の要点だけ。Claude が人に短く伝えたいとき
- `list_prefectures` — 入力支援。Claude が「対応している都道府県は？」と聞かれたら答えられる

すべて同じ `birthInputSchema`（Zod）を共有しているので、Claude 側から見た入力の一貫性が保たれます。

### 3. ビルド

ESM のモジュール解決でつまずきがちな相対 import を避けるため、**esbuild で単一ファイルにバンドル** しています（`dist/index.js`、約 43KB）。`node_modules` は external として残すので Claude 用設定もシンプルです。

---

## 使い方

### 前提

- Node.js 20+ / pnpm（または npm / yarn）

### セットアップ

```bash
git clone https://github.com/URA-H/threefortune-mcp.git
cd threefortune-mcp
pnpm install
pnpm build
```

`dist/index.js` が生成されます。

### 直接起動（動作確認用）

```bash
node dist/index.js
```

JSON-RPC リクエストを stdin に流すと反応します。実利用は Claude Code 等のクライアント経由が前提。

---

## Claude Code への登録

```bash
claude mcp add threefortune-mcp -- node /absolute/path/to/threefortune-mcp/dist/index.js
```

登録後は Claude Code 内で `/mcp` で接続状態を確認できます。

その後 Claude に対して例えば:

> 「私の生年月日は 1995-04-18、男性、出生時刻は 10:30、東京都生まれです。星読みの結果を要点だけ教えてください」

と頼むと、Claude が `hoshiyomi_summary` を呼びにいきます。

---

## 動作確認 / テスト

```bash
pnpm test          # 占術ロジックの動作確認
pnpm typecheck     # 型チェックのみ
pnpm dev           # tsx で開発実行
pnpm inspect       # MCP Inspector で対話的に検査
```

`pnpm test` では vendor 元の星読みAI のテスト（命盤計算など）と、本リポジトリの統合スモークテストの両方が走ります。

---

## 今後の予定

- 命盤の可視化（ASCII 表現や SVG）を返すツールの追加
- 相性鑑定（2 人分の入力を取って三術で比較）ツールの追加
- 必要なら HTTP transport 対応（現状は stdio のみ）

> StockLens（株式分析）の MCP 化は別リポジトリ（`stocklens-mcp` 予定）で扱います。本リポジトリは占術専用とします。

---

## このリポジトリについて

個人開発のポートフォリオ作品の1つです。**MCP（Model Context Protocol）** という比較的新しいプロトコルに触れたかったことと、すでに公開している自分の作品同士を技術的に繋ぐ実験を兼ねています。

関連リポジトリ:
- [URA-H/stocklens](https://github.com/URA-H/stocklens) — 日本株 AI 銘柄分析
- [URA-H/hoshi-yomi-ai](https://github.com/URA-H/hoshi-yomi-ai) — 東洋占術 AI

## ライセンス・注意事項

- 本プロジェクトは学習・個人開発目的のものです
- `hoshiyomi_*` ツールの出力は診断や予言ではありません
- 重大な意思決定は、占いや AI の出力ではなくご自身の判断と専門家への相談で行ってください

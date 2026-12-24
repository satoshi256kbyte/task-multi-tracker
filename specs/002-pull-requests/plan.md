# Implementation Plan: プルリクエストとマージリクエストの取得(pull-requests)

**Branch**: `002-pull-requests` | **Date**: 2026-12-24 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-pull-requests/spec.md`

## Summary

001 の課題ボードに、GitHub のプルリクエストと GitLab のマージリクエストを足す。一覧にだけ出し、ガントには出さない。
作り方は [docs/](../../docs/README.md) が決めているので、この計画は 001 の構成の差分だけを書く。

- `Task` に `kind` を足し、控えの版を 2 にする([docs/データ構造.md](../../docs/データ構造.md))
- GitHub は課題の API が両方を返すので、呼び出しを増やさない([docs/外部API.md](../../docs/外部API.md#github))
- GitLab は課題のあとにマージリクエストを取り、続きに `stream` を持つ
- 一覧に種類の列、ガントの上に案内を足す([docs/画面構成.md](../../docs/画面構成.md#課題の画面))

## Technical Context

001 と同じ([001 の plan](../001-mvp-task-board/plan.md))。追加の依存はない。

**Language/Version**: TypeScript 6.0.3、Node.js 26

**Primary Dependencies**: 001 と同じ。実行時の追加依存なし

**Storage**: `cache.json`(版 2)

**Testing**: Vitest、fast-check、MSW、ExTester(001 と同じ)

**Target Platform**: VS Code 1.100 以上

**Project Type**: VS Code 拡張機能(1つのパッケージ)

**Performance Goals**: 001 と同じ(保存した控えからの描画は通信なし)。数値の閾値は設けない

**Constraints**: ページの上限 20 は、GitLab では課題とマージリクエストを合わせて数える。読み取りだけ。トークンと URL を出さない

**Scale/Scope**: 1シナリオ(`switch-task-view/list-pull-requests-only`)の追加と、既存シナリオの確認の追加

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
| --- | --- | --- |
| I トークンを守る | 合格 | 種類、状態も `textContent` で入れ、未知の状態は「不明」(FR-005、FR-012) |
| II 読み取り専用 | 合格 | GET と query だけ。作成、更新、マージはしない(FR-012) |
| III 更新を押したときだけ | 合格 | 通信は更新と全部取り直しだけ。GitHub は呼び出しが増えない(FR-003、FR-014) |
| IV テスト | 合格 | [quickstart.md](quickstart.md) の対応表で割り当てる。製品のコードにテスト用の分岐を入れない |
| V 品質ゲート | 合格 | docs/品質.md のゲートを変えない。`pdd-verify` は実装後、PR の前 |
| VI シンプルさ | 合格 | 実行時の依存0。種類の絞り込み、定期更新は作らない |
| 技術スタックの制約 | 合格 | 変更なし |

設計後の再判定(2026-12-24): 合格。[data-model.md](data-model.md) と [contracts/](contracts/) で、控えの型にトークンと URL を
持たないこと、Webview の `state` に `url` を入れないことを確かめた。違反はないので Complexity Tracking は空。

## Design Feedback

*GATE: Every row must have a design PR before /speckit.tasks, and be merged before this feature's PR is merged.
Write "None" in a row when nothing changes.*

出どころは spec.md の Design Feedback と、この計画の調査([research.md](research.md))。計画で新しく出た変更はない。
すべての行に設計の PR #17 があるが、未マージ。`/speckit.tasks` の前に確かめる。product-model/ の行は、人の承認が要る。

| Target | Section | Change | Design PR | Status |
| --- | --- | --- | --- | --- |
| product-model/ | entities/task.md の Status、capabilities/switch-task-view | 下書き(draft)の状態と、閉じたものの並びのシナリオ(`list-pull-requests-only`)がない(FR-005、FR-009)。ガントの案内の件数をサービスの印で絞る振る舞い(`hide-a-service`)も足す | #17 | pr-open |
| docs/ | 外部API.md の GitHub の Task 表(`status`) | `draft` を、開いているときだけにする(GitLab と同じ規則。FR-005) | #17 | pr-open |
| docs/ | 外部API.md の GitHub Projects | `OPEN`、`CLOSED`、`MERGED`、`isDraft` から状態への写し方を、FR-005 の表で足す | #17 | pr-open |
| docs/ | データ構造.md の控え | 続きの種類は2つの語だけ、ページ番号は 1 から 20 の整数だけ。外れたら使わない(FR-006) | #17 | pr-open |
| docs/ | セキュリティ.md の表示の決まり | 題名だけでなく、状態、種類、取得元の名前も textContent で入れる。未知の状態は「不明」(FR-005、FR-012) | #17 | pr-open |
| docs/ | データ構造.md の控え | 種類(`kind`)は3つの値だけ。外れたら控えを使わない(FR-001、FR-011) | #17 | PR open |

## Project Structure

### Documentation (this feature)

```text
specs/002-pull-requests/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── cache-file.md
│   └── webview-messages.md
├── checklists/
└── tasks.md             # /speckit.tasks が作る(この計画では作らない)
```

### Source Code (repository root)

001 の構成のまま。変えるところだけ。

```text
src/
├── core/         # types.ts(kind、stream)、normalize.ts(状態の写し)、sort.ts、messages.ts(PR と MR の数)
├── adapters/     # github.ts(pull_request の判定)、github-projects.ts(PullRequest)、gitlab.ts(マージリクエストと stream)
├── storage/      # cache.ts(version 2、stream の検査)
├── extension/    # refetch.ts(stream を覚える)
└── webview/      # render.ts(種類の列、不明、ガントの案内)
test/
├── unit/  property/  e2e/switch-task-view/list-pull-requests-only.test.ts  fake-api/
```

**Structure Decision**: 001 と同じ1つのパッケージ。新しいモジュールは足さない。

## Complexity Tracking

違反なし。

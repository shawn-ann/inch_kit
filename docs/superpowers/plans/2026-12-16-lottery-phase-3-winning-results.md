# 双色球 Phase 3：开奖比对与中奖结果展示 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 已保存的选号记录在目标期号开奖后，自动展示中奖等级（一等奖至六等奖或未中奖）及命中细节。

**Architecture:** `packages/core` 提供纯函数 `judgeDraw` 判定等级与命中号码；`apps/web` 不给 `picks` 加字段，读取时按 `target_issue = draws.issue` 左连接实时计算结果；“我的”页打开时复用 `ensureFresh()` 同步开奖数据，卡片展示结果、开奖号码和命中标记。

**Tech Stack:** TypeScript strict、Vitest、Drizzle ORM + SQLite、Next.js App Router、React + Testing Library。

**Spec:** `docs/features/lottery/requirements/phase-3.md` 与 `docs/features/lottery/design.md`（Phase 3 技术设计）。

## Global Constraints

- 号码为两位字符串（如 `"07"`），红球 01–33、蓝球 01–16。
- `packages/core` 不依赖 React、Next.js、浏览器 API 或数据库客户端。
- 不使用 `any`；不新增依赖。
- 不修改 `picks` 表结构，不做数据库迁移。
- 中奖判定只依据官方规则，不展示奖金金额。
- 提交信息使用约定式前缀；中文界面沿用浅色视觉规范，最大宽度 480px。
- 每个任务结束运行相关测试；全部完成后运行 `pnpm typecheck`、`pnpm lint`、`pnpm test`。

## Review Focus

- 目标期号已保存但 `draws` 中还没有该期：结果必须是 `pending`（“待开奖”），不能被当作未中奖。
- 旧记录 `targetIssue` 为 `null`，即使库里有开奖数据：必须是 `no-target`（“目标期号未指定”），不能错配任意一期。
- 开奖数据被修正后重新读取：结果与命中详情必须随之变化，不能缓存旧等级。
- 打开“我的”页时同步失败但本地已有开奖数据：已开奖记录仍要显示正确结果，同时展示失败提示与最近成功更新时间。
- 多条件等级边界：四等奖（5+0 / 4+1）、五等奖（4+0 / 3+1）、六等奖（2+1 / 1+1 / 0+1）以及 3+0 未中奖都必须正确。

---

### Task 1: 核心中奖判定规则

**Files:**
- Create: `packages/core/src/winning.ts`
- Create: `packages/core/test/winning.test.ts`
- Modify: `packages/core/src/index.ts`

**Interfaces:**
- Consumes: 无。
- Produces:
  - `type PrizeLevel = 1 | 2 | 3 | 4 | 5 | 6`
  - `type WinningNumbers = { reds: string[]; blue: string }`
  - `type DrawMatch = { level: PrizeLevel | null; redHits: string[]; redHitCount: number; blueHit: boolean }`
  - `PRIZE_LEVEL_LABELS: Record<PrizeLevel, string>`（`1: "一等奖"` … `6: "六等奖"`）
  - `judgeDraw(pick: WinningNumbers, draw: WinningNumbers): DrawMatch`

- [ ] **Step 1: 写失败测试**

在 `packages/core/test/winning.test.ts` 覆盖全部等级组合与命中详情：

```ts
const draw = { reds: ["01","02","03","04","05","06"], blue: "07" };
```

断言示例：
- 6+1 → `level: 1`, `redHitCount: 6`, `redHits` 为全部 6 个升序红球, `blueHit: true`
- 6+0 → `level: 2`
- 5+1 → `level: 3`
- 5+0 与 4+1 → `level: 4`
- 4+0 与 3+1 → `level: 5`
- 2+1、1+1、0+1 → `level: 6`
- 3+0、2+0、1+0、0+0 → `level: null`
- 候选号码乱序时 `redHits` 仍按升序；命中 `redHits` 只包含实际交集号码
- `PRIZE_LEVEL_LABELS[1] === "一等奖"`、`PRIZE_LEVEL_LABELS[6] === "六等奖"`

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/core test -- test/winning.test.ts`
Expected: FAIL，`winning` 模块/导出不存在。

- [ ] **Step 3: 实现 `packages/core/src/winning.ts` 并从 `index.ts` 导出**

用红球交集计数与蓝球相等判定等级；`redHits` 按字符串升序（两位字符串可直接字典序）；用查表或清晰条件映射到 `PrizeLevel | null`。`redHitCount = redHits.length`。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/core test -- test/winning.test.ts`
Expected: PASS，全部用例通过。

- [ ] **Step 5: 提交**

```bash
git add packages/core/src/winning.ts packages/core/src/index.ts packages/core/test/winning.test.ts
git commit -m "feat(core): add lottery prize judgement"
```

---

### Task 2: picks 读取时关联开奖并计算结果

**Files:**
- Modify: `apps/web/lib/db/picks.ts`
- Modify: `apps/web/lib/db/picks.test.ts`

**Interfaces:**
- Consumes: `judgeDraw`, `DrawMatch`（来自 `@inchkit/core`）。
- Produces（从 `apps/web/lib/db/picks.ts` 导出）：
  - `type PickResult = { status: "no-target" } | { status: "pending"; targetIssue: string } | { status: "settled"; targetIssue: string; match: DrawMatch; draw: { issue: string; drawDate: string; reds: string[]; blue: string } }`
  - `type PickRecordWithResult = PickRecord & { result: PickResult }`
  - `listPicksWithResults(db: Db): PickRecordWithResult[]`

- [ ] **Step 1: 写失败测试**

在 `apps/web/lib/db/picks.test.ts` 增加测试（用 `upsertDraws` 从 `./repository` 写入开奖样本），覆盖 Review Focus 中的前 3 条：
- 保存 `targetIssue: "2026139"` 的 pick，无该期开奖 → `result` 为 `{ status: "pending", targetIssue: "2026139" }`；即使库中存在其他期开奖也不变。
- 保存 `targetIssue: null` 的 pick（调用 `savePicks(..., null, ...)`），库中存在开奖 → `result` 为 `{ status: "no-target" }`。
- 写入 `2026139` 开奖，pick 命中 3 红 + 1 蓝 → `settled`，`match.level === 5`，`redHits` 正确，`blueHit === true`，`draw` 字段等于开奖。
- 更新同一期开奖使该 pick 变成未中奖 → 再次 `listPicksWithResults` 后 `match.level === null`。
- 列表仍按 `selectedAt DESC, id DESC` 排序。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/web test -- lib/db/picks.test.ts`
Expected: FAIL，`listPicksWithResults` 不存在或类型不匹配。

- [ ] **Step 3: 实现 `listPicksWithResults`**

在 `apps/web/lib/db/picks.ts`：
- 导出上述类型。
- 查询 `picksTable` 左连接 `drawsTable`，条件 `eq(picksTable.targetIssue, drawsTable.issue)`（从 `./schema` 引入 `draws as drawsTable`）。
- 排序 `desc(picksTable.selectedAt), desc(picksTable.id)`。
- 用现有 `toRecord(row.pick)` 转换 pick。
- 结果映射：无 `targetIssue` → `no-target`；`draw === null` → `pending`；否则 `judgeDraw(pick, draw)` 构造 `settled`。
- 保留现有 `listPicks`、`savePicks`、`deletePick` 行为不变。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/web test -- lib/db/picks.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/web/lib/db/picks.ts apps/web/lib/db/picks.test.ts
git commit -m "feat(web): derive pick results from draws"
```

---

### Task 3: `GET /api/picks` 返回中奖结果

**Files:**
- Modify: `apps/web/lib/api/picks-handler.ts`
- Modify: `apps/web/app/api/picks-route.test.ts`

**Interfaces:**
- Consumes: `listPicksWithResults`、`PickRecordWithResult`（Task 2）。
- Produces: `GET /api/picks` 的 `{ items: PickRecordWithResult[] }`；`POST`、`DELETE` 响应不变。

- [ ] **Step 1: 写失败测试**

在 `apps/web/app/api/picks-route.test.ts` 增加：
- 保存目标期号 `2026139` 的号码后，`GET` 返回的 item 包含 `result: { status: "pending", targetIssue: "2026139" }`。
- 用 `upsertDraws` 写入 `2026139` 开奖后再次 `GET`，item 的 `result.status === "settled"` 且 `match.level` 为对应等级。
- 无目标期号的记录返回 `result: { status: "no-target" }`（可直接调用 `savePicks` 准备数据或经 POST 传 `targetIssue: null`）。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/web test -- app/api/picks-route.test.ts`
Expected: FAIL，返回项没有 `result`。

- [ ] **Step 3: 修改 `createListPicksHandler`**

把 `listPicks` 改为 `listPicksWithResults`，其余 handler 不变。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/web test -- app/api/picks-route.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/web/lib/api/picks-handler.ts apps/web/app/api/picks-route.test.ts
git commit -m "feat(web): include winning results in picks API"
```

---

### Task 4: “我的”页同步与结果展示

**Files:**
- Modify: `apps/web/components/ball.tsx`
- Modify: `apps/web/components/picks/pick-card.tsx`
- Modify: `apps/web/components/picks/picks-page.tsx`
- Modify: `apps/web/components/picks/picks.test.tsx`
- Modify: `apps/web/app/picks/page.tsx`

**Interfaces:**
- Consumes: `PickRecordWithResult`、`PickResult`、`PRIZE_LEVEL_LABELS`、`formatUpdatedAt`（`@/lib/page-data`）、`getSyncService().ensureFresh()`、`getSyncState(db)`。
- Produces:
  - `Ball({ value, color, hit }: { value: string; color: BallColor; hit?: boolean })`；`hit` 时渲染可见的“中”标记且 `aria-label` 为 `${value} 命中`。
  - `DrawBalls({ reds, blue, matchedReds, blueMatched }: { reds: string[]; blue: string; matchedReds?: string[]; blueMatched?: boolean })`；不传匹配参数时保持原行为。
  - `PickCard({ pick, onDelete }: { pick: PickRecordWithResult; onDelete: (id: number) => void })`
  - `PicksPage({ initialPicks, lastUpdated, syncError }: { initialPicks: PickRecordWithResult[]; lastUpdated: number | null; syncError: string | null })`

- [ ] **Step 1: 写失败组件测试**

更新 `apps/web/components/picks/picks.test.tsx` 的 fixture 为 `PickRecordWithResult`（带 `result`），覆盖：
- `pending`：显示“待开奖”，不显示开奖号码区或中奖等级。
- `settled` 中奖（如 3 红 + 1 蓝）：显示“五等奖”、命中说明“命中 3 红 + 1 蓝”、开奖期号/日期/号码，命中的红球与蓝球带“命中”标记（如 `getByLabelText("02 命中")`），未命中号码无该标记。
- `settled` 未中奖：显示“未中奖”及“命中 3 红，蓝球未命中”或对应数量的说明，不显示等级。
- `no-target`：显示“目标期号未指定”，不显示“待开奖”或中奖等级。
- `PicksPage` 顶部：有 `lastUpdated` 时显示更新时间；`syncError` 存在时显示错误提示，同时已开奖卡片仍显示“五等奖”。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/web test -- components/picks/picks.test.tsx`
Expected: FAIL，缺少新字段与结果展示。

- [ ] **Step 3: 实现展示**

- `ball.tsx`：扩展 `Ball`/`DrawBalls`，命中球增加相对定位的小号“中”角标与 `aria-label`；保留原球样式与文本。
- `pick-card.tsx`：按 `pick.result.status` 渲染状态标签、开奖信息、命中球与命中说明；`explanation`、删除确认、时间等既有内容保留。文案固定：
  - 等级标签使用 `PRIZE_LEVEL_LABELS[level]`，否则“未中奖”
  - 命中说明：`命中 ${redHitCount} 红 + ${blueHit ? "1" : "0"} 蓝` 命中时附等级，如 `命中 3 红 + 1 蓝 · 五等奖`；未中奖为 `命中 ${redHitCount} 红，蓝球未命中`（蓝球命中但未中奖不会发生，可统一用 `蓝球命中`/`蓝球未命中`）
  - 开奖区标注“开奖号码”并展示期号与 `drawDate`
- `picks-page.tsx`：新增 `lastUpdated`、`syncError` 属性；顶部使用 `formatUpdatedAt` 展示“开奖数据更新于 …”，失败时展示 `role="alert"` 提示；删除逻辑不变。
- `app/picks/page.tsx`：`await connection()`；`const syncResult = await getSyncService().ensureFresh()`；读取 `listPicksWithResults(db)` 与 `getSyncState(db)`；传 `lastUpdated={state?.lastSuccessAt ?? null}`、`syncError={syncResult.ok ? null : (syncResult.error ?? "同步失败")}`。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/web test -- components/picks/picks.test.tsx`
Expected: PASS。

- [ ] **Step 5: 全量验证并更新文档状态**

Run: `pnpm typecheck && pnpm lint && pnpm test`
Expected: 全部通过。

将 `docs/features/lottery/requirements/phase-3.md`、`design.md`、`docs/features/lottery/README.md`、`docs/README.md` 中 Phase 3 状态改为“已实现”，并更新根 `README.md` 当前状态与路线描述（Phase 3 已实现）。

- [ ] **Step 6: 提交**

```bash
git add apps/web/components/ball.tsx apps/web/components/picks apps/web/app/picks/page.tsx docs README.md
git commit -m "feat(web): show winning results on picks page"
```

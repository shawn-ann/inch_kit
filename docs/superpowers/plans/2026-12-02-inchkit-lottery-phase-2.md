# 双色球 Phase 2 实施计划

> **2026-12-02 修订**：执行完成后，将“评估维度”拆分为“生成策略 + 约束条件 + 展示指标”，随机对照成为显式策略。以 `docs/features/lottery/requirements/phase-2.md` 与 `docs/features/lottery/design.md` 的 Phase 2 部分为准；下方部分任务描述为初版记录。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在现有 Phase 1 基础上增加规则化号码生成、候选勾选和待开奖记录，形成“生成 → 选号 → 我的”闭环。

**Architecture:** `packages/core` 新增纯函数生成器（权重、硬约束、策略、说明）；`apps/web` 新增 picks 表、生成/选号 API、底部标签、生成页和我的页。生成在服务端调用 core，选号写入 SQLite。

**Tech Stack:** Node.js、pnpm、Next.js 16 App Router、React 19、TypeScript、Tailwind CSS、ECharts、SQLite（better-sqlite3）、Drizzle ORM、Zod、Vitest。

**Spec:** `docs/features/lottery/requirements/phase-2.md` 与 `docs/features/lottery/design.md`（Phase 2 部分）

## Global Constraints

- 只做 Phase 2；开奖比对、中奖等级、已开奖状态留给 Phase 3。
- 规则生成逻辑只在 `packages/core` 实现，页面和 API 不得重复实现。
- 冷热/遗漏是权重；和值 80–120、奇数 2–4、大号 2–4、三区每区 1–3 是硬约束；连号/重号只评估。
- 至少选择一个评估维度；无解时抛错并提示，不放宽规则。
- 同一次生成内候选不得完全重复；不同次保存相同号码不重复入库。
- 期号、号码格式、统计口径沿用 Phase 1。
- `packages/core` 不依赖 React、Next.js、Node API、数据库。
- TypeScript `strict: true`，不使用 `any`。
- 沿用浅色视觉方案和最大宽度 480px；底部标签“走势 / 生成 / 我的”。
- Next 16 启用 Cache Components：不要新增 `dynamic`/`runtime` 导出；数据库页面用 `await connection()`。
- 每个任务结束前运行对应测试并提交。

## Review Focus

1. **无解规则**：达到重试上限时必须报错，绝不能返回违反硬约束的号码。测试放在 Task 2。
2. **说明一致性**：说明中的和值/奇偶/大小/三区/连号/重号必须与号码实际值一致。测试放在 Task 2。
3. **重复候选与重复保存**：同批不重复；跨批次保存相同号码只保留一条。测试放在 Task 2 和 Task 3。
4. **未选维度不生效**：未勾选的和值/奇偶/大小/三区不得成为约束，未勾选的冷热/遗漏不得影响权重。测试放在 Task 1 和 Task 2。
5. **参数边界**：空维度、非法组数/区间、10 组候选、历史数据不足时都要有明确行为。测试放在 Task 1 和 Task 2。

---

### Task 1: 生成基础类型、随机源、权重与约束

**Files:**
- Create: `packages/core/src/generation/types.ts`
- Create: `packages/core/src/generation/random.ts`
- Create: `packages/core/src/generation/weights.ts`
- Create: `packages/core/src/generation/rules.ts`
- Create: `packages/core/src/generation/index.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/test/generation-foundation.test.ts`

**Interfaces:**
- Produces:
  - `type DimensionKey`, `type CandidateStrategy`, `type GenerationParams`
  - `type WeightedNumber = { number: string; weight: number }`
  - `class GenerationValidationError extends Error`
  - `class GenerationImpossibleError extends Error`
  - `createSeededRng(seed: number): () => number`
  - `computeWeights(draws: Draw[], strategy: CandidateStrategy): { red: WeightedNumber[]; blue: WeightedNumber[] }`
  - `validateGenerationParams(params: GenerationParams): void`
  - `isValidCandidateNumbers(reds: string[], blue: string): boolean`
  - `isCandidateValid(reds: string[], blue: string, dimensions: DimensionKey[]): boolean`

- [ ] **Step 1: 写失败的基础测试**

覆盖：

- 同一 seed 的随机序列一致，不同 seed 序列不同。
- 冷热权重：出现 4 次的号码权重大于出现 1 次的号码。
- 冷号权重：出现 1 次的号码权重大于出现 4 次的号码。
- 遗漏权重：遗漏 3 期的号码权重大于遗漏 0 期的号码。
- 均衡权重是冷热与遗漏的几何平均。
- 随机策略所有号码权重为 1。
- `isCandidateValid` 分别拒绝和值越界、奇数个数越界、大号个数越界、三区为空/超过 3。
- 未选中的维度不参与校验。
- 参数为空维度、非法组数、非法区间、重复维度时抛 `GenerationValidationError`。
- `isValidCandidateNumbers` 接受 `01/33/16` 边界，拒绝重复/越界/数量错误。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/core test -- generation-foundation`
Expected: FAIL，找不到模块。

- [ ] **Step 3: 实现类型、随机源、权重与规则**

- 随机源用 mulberry32；返回 `[0,1)`。
- 权重按设计 P2-5；冷热、冷号、遗漏、均衡、随机五种策略。
- 硬约束按设计 P2-6，只校验传入维度。
- 参数校验：`range` 为 30/50/100；`count` 为 3/5/10；`dimensions` 非空且无重复。
- 在 `generation/index.ts` 汇总导出，并在 `packages/core/src/index.ts` 导出。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/core test -- generation-foundation`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add packages/core
git commit -m "feat(core): add generation weights and rule validation"
```

---

### Task 2: 候选生成与说明

**Files:**
- Create: `packages/core/src/generation/generator.ts`
- Create: `packages/core/src/generation/explanation.ts`
- Modify: `packages/core/src/generation/types.ts`
- Modify: `packages/core/src/generation/index.ts`
- Test: `packages/core/test/generation.test.ts`

**Interfaces:**
- Consumes: Task 1 的类型、`createSeededRng`、`computeWeights`、`isCandidateValid`
- Produces:
  - `DEFAULT_GENERATION_PARAMS`
  - `type CandidateMetrics`, `type Candidate`, `type GenerationResult`
  - `generateCandidates(draws: Draw[], params: GenerationParams, options?: { seed?: number; rng?: () => number; maxAttemptsPerCandidate?: number }): GenerationResult`
  - `buildMetrics(reds: string[], blue: string, draws: Draw[]): CandidateMetrics`
  - `buildExplanation(candidate: Pick<Candidate, "reds" | "blue" | "strategy">, metrics: CandidateMetrics, params: GenerationParams, draws: Draw[]): string`

- [ ] **Step 1: 写失败的生成测试**

覆盖：

- 固定 seed 下，同参数生成结果完全一致。
- 默认参数生成 5 组，策略顺序为热号型、冷号型、遗漏型、均衡型、随机对照。
- 所有候选满足所选硬约束。
- 同批候选号码不完全重复。
- `count=10` 时仍不重复。
- 只选和值时，所有候选和值在 80–120；只选奇偶时奇数都在 2–4。
- 只选和值时，候选策略仅使用 `random`，不出现热号型/冷号型/遗漏型/均衡型。
- 只选冷热时，策略只出现热号型/冷号型/随机对照；只选遗漏时只出现遗漏型/随机对照。
- 注入恒为 0 的 rng + 和值约束 + `maxAttemptsPerCandidate=5` 时抛 `GenerationImpossibleError`。
- 历史数据只有 3 期时仍能生成，说明中写实际参考 3 期。
- 说明包含策略标签、参考期数，以及实际和值/奇偶/大小/三区/连号/重号。
- 说明中的数值与号码计算结果一致。
- 非法参数抛 `GenerationValidationError`。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/core test -- generation.test`
Expected: FAIL，找不到 `generateCandidates`。

- [ ] **Step 3: 实现生成器与说明**

- 按设计 P2-7 实现：参数校验 → 区间数据 → 策略序列 → 加权无放回抽样 → 硬约束校验 → 去重 → 重试。
- 默认策略：`["hot","cold","omission","balanced","random"]`；维度未选中时降级为 `balanced`/`random`。
- 每个候选默认最多 5000 次；超过抛 `GenerationImpossibleError`。
- `buildMetrics` 计算选中维度对应的指标；说明只展开选中维度，文案来自实际值。
- 生成结果返回 `seed`。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/core test`
Expected: 全部 PASS。

- [ ] **Step 5: 提交**

```bash
git add packages/core
git commit -m "feat(core): generate rule-based lottery candidates"
```

---

### Task 3: picks 表与数据访问

**Files:**
- Modify: `apps/web/lib/db/schema.ts`
- Modify: `apps/web/lib/db/client.ts`
- Create: `apps/web/lib/db/picks.ts`
- Test: `apps/web/lib/db/picks.test.ts`

**Interfaces:**
- Consumes: `Candidate`、`GenerationParams`、`CandidateMetrics`、`DimensionKey`
- Produces:
  - `type PickRecord = { id: number; reds: string[]; blue: string; strategy: string; referenceRange: number; dimensions: DimensionKey[]; metrics: CandidateMetrics; explanation: string; status: "pending"; selectedAt: number; createdAt: number }`
  - `savePicks(db: Db, candidates: Candidate[], params: GenerationParams, now?: number): { saved: PickRecord[]; duplicates: number }`
  - `listPicks(db: Db): PickRecord[]`
  - `deletePick(db: Db, id: number): boolean`

- [ ] **Step 1: 写失败的 picks 测试**

覆盖：

- 保存 2 条后 `listPicks` 返回 2 条，字段 JSON 往返正确。
- 重复保存相同红球+蓝球：`duplicates=1`，库中仍 1 条。
- 红球相同、蓝球不同可保存为两条。
- `listPicks` 按 `selectedAt` 倒序。
- `deletePick` 删除成功返回 true，不存在返回 false。
- 唯一索引存在。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/web test -- picks`
Expected: FAIL，找不到模块。

- [ ] **Step 3: 实现 schema、DDL 与 repository**

- `picks` 表字段按设计 P2-9；`(reds, blue)` 唯一索引。
- `client.ts` 的 DDL 增加 `CREATE TABLE IF NOT EXISTS picks` 与唯一索引。
- `savePicks` 先查重，再插入；返回已保存记录与重复数量。
- JSON 字段用 Drizzle 的 `text(..., { mode: "json" })`。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/web test -- picks`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/web/lib/db
git commit -m "feat(web): add picks persistence"
```

---

### Task 4: 生成 API

**Files:**
- Create: `apps/web/lib/api/generate-handler.ts`
- Create: `apps/web/app/api/generate/route.ts`
- Test: `apps/web/app/api/generate-route.test.ts`

**Interfaces:**
- Consumes: `getAllDrawsAsc`、`generateCandidates`、`validateGenerationParams`
- Produces:
  - `createGenerateHandler(options: { db: Db; generate?: typeof generateCandidates; nextSeed?: () => number }): (request: Request) => Promise<Response>`
  - `POST /api/generate` → `{ candidates, seed }`

- [ ] **Step 1: 写失败的生成 API 测试**

覆盖：

- 合法参数返回 200 和候选数组，默认 5 组。
- 空维度/非法组数返回 422。
- 无解时返回 422，错误码 `generation_impossible`。
- 请求体不是合法 JSON 返回 422。
- 测试注入固定 seed 和 mock generator，不依赖真实随机。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/web test -- generate-route`
Expected: FAIL。

- [ ] **Step 3: 实现 handler 与路由**

- `createGenerateHandler` 读取 JSON，调用 `validateGenerationParams`，取全部升序开奖，调用生成器。
- `nextSeed` 默认用 `crypto.randomInt(0, 0xffffffff)`。
- 成功 200；参数错误 422 `invalid_params`；无解 422 `generation_impossible`。
- 路由文件用 `getDb()` 创建 handler；不导出 `dynamic`/`runtime`。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/web test -- generate-route`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/web/lib/api/generate-handler.ts apps/web/app/api/generate
git commit -m "feat(web): add candidate generation api"
```

---

### Task 5: 选号 API

**Files:**
- Create: `apps/web/lib/api/picks-handler.ts`
- Create: `apps/web/app/api/picks/route.ts`
- Test: `apps/web/app/api/picks-route.test.ts`

**Interfaces:**
- Consumes: `savePicks`、`listPicks`、`deletePick`、`isCandidateValid`、`isValidCandidateNumbers`
- Produces:
  - `createSavePicksHandler(db: Db): (request: Request) => Promise<Response>`
  - `createListPicksHandler(db: Db): () => Promise<Response>`
  - `createDeletePickHandler(db: Db): (request: Request) => Promise<Response>`
  - `POST/GET/DELETE /api/picks`

- [ ] **Step 1: 写失败的 picks API 测试**

覆盖：

- POST 保存 2 条返回 `saved` 与 `duplicates=0`。
- 重复保存返回 `duplicates>0`，库中不重复。
- 非法号码/违反硬约束返回 422；非法 params 也返回 422。
- GET 返回按时间倒序的记录。
- DELETE `?id=` 删除返回 `{ deleted: true }`；不存在返回 `{ deleted: false }`。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/web test -- picks-route`
Expected: FAIL。

- [ ] **Step 3: 实现 handler 与路由**

- POST 校验每个候选号码格式和硬约束，同时校验 `params`；非法返回 422。
- POST 调用 `savePicks`；GET 调用 `listPicks`；DELETE 从查询参数读 id。
- 路由文件注入 `getDb()`；不导出 `dynamic`/`runtime`。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/web test -- picks-route`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/web/lib/api/picks-handler.ts apps/web/app/api/picks
git commit -m "feat(web): add picks api"
```

---

### Task 6: 底部标签与 Phase 1 接入

**Files:**
- Create: `apps/web/components/lottery-tabs.tsx`
- Modify: `apps/web/components/lottery-page.tsx`
- Test: `apps/web/components/components.test.tsx`

**Interfaces:**
- Produces: `LotteryTabs({ active }: { active: "trend" | "generate" | "picks" })`
- 链接：`/`、`/generate`、`/picks`

- [ ] **Step 1: 写失败的标签测试**

覆盖：渲染“走势 / 生成 / 我的”；链接 href 正确；当前项有 `aria-current="page"`。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/web test -- components`
Expected: FAIL，找不到 `LotteryTabs`。

- [ ] **Step 3: 实现标签并接入走势页**

- 固定底部、最大宽度 480px、浅色卡片；使用 `next/link`。
- Phase 1 的 `LotteryPage` 底部加 `<LotteryTabs active="trend" />`，主内容增加底部安全间距。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/web test -- components`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/web/components
git commit -m "feat(web): add lottery bottom tabs"
```

---

### Task 7: 生成页 UI

**Files:**
- Create: `apps/web/components/generation/parameter-panel.tsx`
- Create: `apps/web/components/generation/candidate-card.tsx`
- Create: `apps/web/components/generation/generate-page.tsx`
- Create: `apps/web/app/generate/page.tsx`
- Test: `apps/web/components/generation/generation.test.tsx`

**Interfaces:**
- Produces:
  - `ParameterPanel({ params, onChange, onGenerate, loading }: { params: GenerationParams; onChange: (next: GenerationParams) => void; onGenerate: () => void; loading: boolean })`
  - `CandidateCard({ candidate, selected, onToggle }: { candidate: Candidate; selected: boolean; onToggle: () => void })`
  - `GeneratePage()`（客户端组件）

- [ ] **Step 1: 写失败的生成页组件测试**

覆盖：默认参数为 50 期/5 组/冷热+遗漏+和值；切换维度回调；空维度时生成按钮禁用；候选卡片显示策略标签、号码与说明；点击勾选回调。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/web test -- generation`
Expected: FAIL。

- [ ] **Step 3: 实现参数区、候选卡片与页面**

- 参数区常驻，按视觉方案 A。
- 生成页调用 `POST /api/generate`；成功后清空勾选并展示候选。
- 底部固定“已选 N 组 + 确定选择”；确定后调用 `POST /api/picks`。
- 保存成功提示“已保存 N 注”；重复时提示“该号码已保存”。
- 无解/请求失败显示明确错误和重试。
- `app/generate/page.tsx` 渲染客户端生成页和 `LotteryTabs active="generate"`。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/web test -- generation`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/web/components/generation apps/web/app/generate
git commit -m "feat(web): add candidate generation page"
```

---

### Task 8: 我的页 UI

**Files:**
- Create: `apps/web/components/picks/pick-card.tsx`
- Create: `apps/web/components/picks/picks-page.tsx`
- Create: `apps/web/app/picks/page.tsx`
- Test: `apps/web/components/picks/picks.test.tsx`

**Interfaces:**
- Consumes: `PickRecord`
- Produces:
  - `PickCard({ pick, onDelete }: { pick: PickRecord; onDelete: (id: number) => void })`
  - `PicksPage({ initialPicks }: { initialPicks: PickRecord[] })`
  - `app/picks/page.tsx`：`await connection()` → `listPicks(getDb())` → 渲染

- [ ] **Step 1: 写失败的我的页测试**

覆盖：渲染号码、策略、参考区间、选中时间、状态“待开奖”；空状态显示去生成入口；点击删除先触发确认，确认后回调。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/web test -- picks.test`
Expected: FAIL。

- [ ] **Step 3: 实现我的页**

- 列表按时间倒序；删除用二次确认，成功后从列表移除。
- `DELETE /api/picks?id=`；失败提示。
- 空状态链接到 `/generate`。
- `app/picks/page.tsx` 使用 `connection()` 并加 `LotteryTabs active="picks"`。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/web test -- picks.test`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/web/components/picks apps/web/app/picks
git commit -m "feat(web): add saved picks page"
```

---

### Task 9: 端到端验收与文档收尾

**Files:**
- Modify: `README.md`
- Modify: `docs/features/lottery/README.md`
- Modify: `docs/README.md`
- Modify: `docs/features/lottery/requirements/phase-2.md`
- Modify: `docs/features/lottery/design.md`

- [ ] **Step 1: 运行完整检查**

```bash
pnpm install
pnpm -r typecheck
pnpm -r lint
pnpm -r test
pnpm build
```

Expected: 全部通过。

- [ ] **Step 2: 启动应用并手动验证**

Run: `pnpm dev`

逐项验证：

- 走势 / 生成 / 我的 三个标签正常切换；
- 默认参数生成 5 组，候选不重复且符合硬约束；
- 修改区间/组数/维度后重新生成生效；
- 说明中的和值/奇偶/大小/三区/连号/重号与号码一致；
- 勾选 1–2 注并确定，我的页可见，刷新仍在；
- 重复保存相同号码提示且不重复入库；
- 删除记录有二次确认；
- 手机 390px 无横向滚动；
- 走势页 Phase 1 功能未被破坏。

- [ ] **Step 3: 更新文档状态**

- 功能文档 Phase 2 标为“已实现”。
- 需求与设计状态改为“已实现”，补验收日期和变更记录。
- README 补充 Phase 2 使用说明。

- [ ] **Step 4: 提交**

```bash
git add README.md docs
git commit -m "docs: mark lottery phase 2 as implemented"
```

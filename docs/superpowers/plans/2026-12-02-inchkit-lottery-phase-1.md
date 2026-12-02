# 双色球 Phase 1 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个手机优先的双色球 Web 页面，展示官网历史开奖与七类走势图，数据打开时按需同步、失败时回退缓存。

**Architecture:** pnpm monorepo。`packages/core` 存放纯 TypeScript 的解析、校验与统计逻辑；`apps/web` 使用 Next.js App Router，负责页面、API、SQLite 持久化与官网同步。同步层采用单飞锁、冷却和失败回退，SQLite 文件存在本地 `data/` 目录。

**Tech Stack:** Node.js、pnpm、Next.js App Router、React、TypeScript、Tailwind CSS、ECharts、SQLite（better-sqlite3）、Drizzle ORM、Zod、Vitest。

**Spec:** `docs/features/lottery/requirements/phase-1.md` 与 `docs/features/lottery/design.md`

## Global Constraints

- 只做双色球；不做号码生成、购彩跟踪、基金、工具列表首页。
- 数据仅来自中国福利彩票官网；服务端使用 Node `fetch`，禁止用 `curl` 抓取。
- 数据覆盖范围以官网接口实际返回为准（当前 2013001 起，约 2096 期）。
- 期号为业务唯一键；重复同步必须幂等。
- 红球 01–33 取 6 个且不重复；蓝球 01–16 取 1 个；号码统一两位字符串。
- 日期按 `Asia/Shanghai` 处理，存储格式 `YYYY-MM-DD`。
- `packages/core` 不得依赖 React、Next.js、Node API、数据库或浏览器 API。
- 所有统计口径只在 `packages/core/src/stats.ts` 实现，页面不得重复计算。
- TypeScript `strict: true`，不使用 `any`。
- 视觉遵循设计文档 8.1：背景 `#F5F6F8`、卡片 `#FFFFFF`、主文字 `#0F172A`、红球 `#E11D48`、蓝球 `#2563EB`、内容最大宽度 480px、卡片圆角 16–18px。
- SQLite 文件放在 `apps/web/data/`，不提交到版本库。
- 每个任务结束前运行对应测试并提交。

## Review Focus

1. **官网返回空数据或异常结构**：必须同步失败并保留缓存，不能把库清空或展示假数据。测试放在 Task 5。
2. **长时间未打开导致期号缺口**：后续只拉最新页时必须向前翻页直到与本地数据接上。测试放在 Task 5。
3. **区间边界上的重号**：所选区间第一期的重号应与其前一期（区间外）比较，而不是记 0。测试放在 Task 3。
4. **号码边界与非法输入**：`01`、`33`、`16` 必须合法；红球重复、越界、数量不对必须拒绝。测试放在 Task 2。
5. **空库、单期、`range=all`**：统计函数必须返回结构完整的空数组或零值，不能抛错。测试放在 Task 3。

---

### Task 1: 初始化 workspace 与 core 骨架

**Files:**
- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `tsconfig.base.json`
- Create: `.gitignore`
- Create: `packages/core/package.json`
- Create: `packages/core/tsconfig.json`
- Create: `packages/core/vitest.config.ts`
- Create: `packages/core/src/constants.ts`
- Test: `packages/core/test/constants.test.ts`
- Scaffold: `apps/web/`（create-next-app）

**Interfaces:**
- Produces:
  - `RED_MIN`, `RED_MAX`, `BLUE_MIN`, `BLUE_MAX`, `RED_COUNT`
  - `BIG_SMALL_SPLIT: 17`
  - `ZONES: readonly [[1, 11], [12, 22], [23, 33]]`
  - `ALL_RED_NUMBERS: string[]`（`"01"`–`"33"`）
  - `ALL_BLUE_NUMBERS: string[]`（`"01"`–`"16"`）
  - `formatNumber(value: number): string`

- [ ] **Step 1: 初始化 Git 与根 workspace 文件**

先运行 `git init`。

`package.json`：

```json
{
  "name": "inch-kit",
  "private": true,
  "packageManager": "pnpm@10.0.0",
  "scripts": {
    "dev": "pnpm --filter @inchkit/web dev",
    "build": "pnpm --filter @inchkit/web build",
    "test": "pnpm -r test",
    "typecheck": "pnpm -r typecheck",
    "lint": "pnpm -r lint"
  }
}
```

`pnpm-workspace.yaml`：

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

`tsconfig.base.json` 使用 `strict: true`、`target: ES2022`、`moduleResolution: Bundler`、`noUncheckedIndexedAccess: true`。

`.gitignore` 至少包含：`node_modules/`、`.next/`、`dist/`、`apps/web/data/`、`.superpowers/`、`.env*`。

- [ ] **Step 2: 生成 Next.js 应用**

运行：

```bash
pnpm dlx create-next-app@latest apps/web --ts --tailwind --eslint --app --no-src-dir --import-alias "@/*" --use-pnpm --yes
rm -rf apps/web/.git
```

把 `apps/web/package.json` 的 `name` 改为 `@inchkit/web`，并确认它继承根依赖。

- [ ] **Step 3: 创建 core 配置并写失败的 constants 测试**

先创建 `packages/core/package.json`、`tsconfig.json`、`vitest.config.ts`（含 `test` / `typecheck` / `lint` 脚本），安装 `vitest` 与 `typescript`，再写下面的测试。

```ts
import { describe, expect, it } from "vitest";
import {
  ALL_BLUE_NUMBERS,
  ALL_RED_NUMBERS,
  BIG_SMALL_SPLIT,
  formatNumber,
} from "../src/constants";

describe("constants", () => {
  it("formats numbers to two digits", () => {
    expect(formatNumber(1)).toBe("01");
    expect(formatNumber(16)).toBe("16");
    expect(formatNumber(33)).toBe("33");
  });

  it("lists all red and blue numbers with boundaries", () => {
    expect(ALL_RED_NUMBERS).toHaveLength(33);
    expect(ALL_RED_NUMBERS[0]).toBe("01");
    expect(ALL_RED_NUMBERS.at(-1)).toBe("33");
    expect(ALL_BLUE_NUMBERS).toHaveLength(16);
    expect(ALL_BLUE_NUMBERS.at(-1)).toBe("16");
    expect(BIG_SMALL_SPLIT).toBe(17);
  });
});
```

- [ ] **Step 4: 运行测试确认失败**

Run: `pnpm --filter @inchkit/core test`
Expected: FAIL，提示找不到 `../src/constants`。

- [ ] **Step 5: 实现常量**

按 Interfaces 实现 `constants.ts`。同时给 `apps/web/package.json` 增加 `"typecheck": "tsc --noEmit"`，保证根目录 `pnpm typecheck` 可用。

- [ ] **Step 6: 运行测试确认通过**

Run: `pnpm install && pnpm --filter @inchkit/core test && pnpm --filter @inchkit/web build`
Expected: 测试 PASS，Next.js build 成功。

- [ ] **Step 7: 提交**

```bash
git add .
git commit -m "chore: scaffold pnpm workspace and core package"
```

---

### Task 2: 开奖类型、解析与校验

**Files:**
- Create: `packages/core/src/types.ts`
- Create: `packages/core/src/parse.ts`
- Create: `packages/core/src/index.ts`
- Test: `packages/core/test/parse.test.ts`

**Interfaces:**
- Consumes: `ALL_RED_NUMBERS`、`ALL_BLUE_NUMBERS`、`formatNumber`
- Produces:
  - `type Draw = { issue: string; drawDate: string; reds: string[]; blue: string }`
  - `type OfficialDrawRecord = { code: string; date: string; red: string; blue: string }`
  - `type OfficialDrawResponse = { state: number; message: string; total: number; result: OfficialDrawRecord[] }`
  - `class DrawValidationError extends Error`
  - `parseDrawRecord(record: OfficialDrawRecord): Draw`
  - `normalizeDraws(records: OfficialDrawRecord[]): Draw[]`（按期号去重、升序）

- [ ] **Step 1: 写失败的解析测试**

覆盖：正常解析、日期去掉 `(二)` 后缀、红球排序、`01/33/16` 边界、红球重复、红球越界、红球数量错误、蓝球越界、期号格式错误、`normalizeDraws` 去重并升序。

关键断言示例：

```ts
expect(parseDrawRecord({
  code: "2026138",
  date: "2026-12-01(二)",
  red: "27,02,14,19,21,24",
  blue: "10",
})).toEqual({
  issue: "2026138",
  drawDate: "2026-12-01",
  reds: ["02", "14", "19", "21", "24", "27"],
  blue: "10",
});

expect(() => parseDrawRecord({ ...valid, red: "02,02,14,19,21,24" }))
  .toThrow(DrawValidationError);
```

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/core test -- parse`
Expected: FAIL，找不到 `parseDrawRecord`。

- [ ] **Step 3: 实现类型、解析与导出**

`parseDrawRecord` 规则：

1. `code` 必须匹配 `/^\d{7}$/`。
2. `date` 取 `split("(")[0]`，必须是合法的 `YYYY-MM-DD`。
3. `red` 按逗号拆分，去空格并补足两位，排序；必须 6 个、互不重复、均在 01–33。
4. `blue` 补足两位，必须在 01–16。
5. 任一失败抛出 `DrawValidationError`，message 包含期号。

`normalizeDraws` 逐条解析，按期号保留最后一条，再按期号升序。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/core test -- parse`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add packages/core
git commit -m "feat(core): parse and validate official draw records"
```

---

### Task 3: 七类走势统计

**Files:**
- Modify: `packages/core/src/types.ts`
- Create: `packages/core/src/stats.ts`
- Test: `packages/core/test/stats.test.ts`

**Interfaces:**
- Consumes: `Draw`、`ALL_RED_NUMBERS`、`ALL_BLUE_NUMBERS`、`BIG_SMALL_SPLIT`、`ZONES`
- Produces:
  - `type StatsRange = 30 | 50 | 100 | "all"`
  - `type NumberCount = { number: string; count: number }`
  - `type Omission = { number: string; value: number }`
  - `type SumPoint = { issue: string; value: number }`
  - `type OddEvenPoint = { issue: string; odd: number; even: number }`
  - `type BigSmallPoint = { issue: string; big: number; small: number }`
  - `type ZonePoint = { issue: string; zones: [number, number, number] }`
  - `type ConsecutiveRepeatPoint = { issue: string; consecutive: number; repeat: number }`
  - `type StatsPayload`
  - `getDrawsForRange(draws: Draw[], range: StatsRange): Draw[]`
  - `computeHotCold(draws: Draw[]): { red: NumberCount[]; blue: NumberCount[] }`
  - `computeOmissions(draws: Draw[]): { red: Omission[]; blue: Omission[] }`
  - `computeSumTrend(draws: Draw[]): SumPoint[]`
  - `computeOddEven(draws: Draw[]): OddEvenPoint[]`
  - `computeBigSmall(draws: Draw[]): BigSmallPoint[]`
  - `computeZoneDistribution(draws: Draw[]): ZonePoint[]`
  - `computeConsecutiveRepeat(draws: Draw[], previous?: Draw): ConsecutiveRepeatPoint[]`
  - `computeStats(draws: Draw[], range: StatsRange): StatsPayload`

`StatsPayload` 形状：

```ts
export type StatsPayload = {
  range: number;
  hotCold: { red: NumberCount[]; blue: NumberCount[] };
  omissions: { red: Omission[]; blue: Omission[] };
  sums: SumPoint[];
  oddEven: OddEvenPoint[];
  bigSmall: BigSmallPoint[];
  zones: ZonePoint[];
  consecutiveRepeat: ConsecutiveRepeatPoint[];
};
```

- [ ] **Step 1: 写失败的统计测试**

用 4 期构造数据，覆盖：

- 红球/蓝球出现次数；
- 遗漏值（最新一期出现为 0，未出现累计）；
- 和值；
- 奇偶、大小、三区；
- 连号对数、重号个数；
- **区间边界重号**：取最近 2 期时，第一期与区间外上一期比较；
- 空数组、单期、`range="all"`。

关键断言示例：

```ts
const draws: Draw[] = [
  { issue: "2026001", drawDate: "2026-01-01", reds: ["01", "02", "03", "04", "05", "06"], blue: "01" },
  { issue: "2026002", drawDate: "2026-01-03", reds: ["02", "06", "07", "08", "09", "10"], blue: "02" },
  { issue: "2026003", drawDate: "2026-01-05", reds: ["06", "11", "12", "13", "14", "15"], blue: "03" },
  { issue: "2026004", drawDate: "2026-01-07", reds: ["06", "16", "17", "18", "19", "20"], blue: "04" },
];

expect(computeSumTrend([draws[0]])).toEqual([{ issue: "2026001", value: 21 }]);

const hot = computeHotCold(draws);
expect(hot.red.find((n) => n.number === "06")?.count).toBe(4);

const boundary = computeConsecutiveRepeat(draws.slice(-2), draws[1]);
expect(boundary[0]?.repeat).toBe(1); // 2026003 与 2026002 重复 06
```

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/core test -- stats`
Expected: FAIL，找不到统计函数。

- [ ] **Step 3: 实现统计函数**

口径严格按设计文档第 6 节：

- 冷热：按号码计数，输出全部号码，未出现计数 0。
- 遗漏：从最新一期向前找最后出现位置；未出现记 `draws.length`。
- 和值：6 个红球数值之和。
- 奇偶：奇数个数与 `6 - 奇数个数`。
- 大小：`>= 17` 为大。
- 三区：`[1,11]`、`[12,22]`、`[23,33]`。
- 连号：每期排序后统计相邻数值差为 1 的对数。
- 重号：与前一期的红球交集数量；区间第一期使用 `previous`。

`computeStats(draws, range)` 先调 `getDrawsForRange`，再计算区间外的前一期用于重号，最后组装 `StatsPayload`；`range` 为 `"all"` 时输出实际期数。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/core test`
Expected: 全部 PASS。

- [ ] **Step 5: 提交**

```bash
git add packages/core
git commit -m "feat(core): add seven lottery trend calculations"
```

---

### Task 4: SQLite schema 与数据访问

**Files:**
- Create: `apps/web/lib/db/schema.ts`
- Create: `apps/web/lib/db/client.ts`
- Create: `apps/web/lib/db/repository.ts`
- Test: `apps/web/lib/db/repository.test.ts`
- Modify: `apps/web/package.json`（添加 `db:generate` 可选脚本与 `test`）
- Modify: `apps/web/next.config.ts`（`serverExternalPackages: ["better-sqlite3"]`）

**Interfaces:**
- Consumes: `Draw`
- Produces:
  - `type Db = BetterSQLite3Database<typeof schema>`
  - `createDb(path?: string): Db`
  - `getDb(): Db`（进程级单例）
  - `type SyncState = { key: string; lastAttemptAt: number | null; lastSuccessAt: number | null; latestIssue: string | null; totalDraws: number }`
  - `upsertDraws(db: Db, draws: Draw[], now?: number): { added: number; updated: number }`
  - `getLatestDraws(db: Db, limit: number): Draw[]`
  - `getDrawsBefore(db: Db, cursor: string, limit: number): Draw[]`
  - `getAllDrawsAsc(db: Db): Draw[]`
  - `countDraws(db: Db): number`
  - `getSyncState(db: Db, key?: string): SyncState | null`
  - `saveSyncState(db: Db, state: SyncState): void`

- [ ] **Step 1: 安装依赖并写失败的 repository 测试**

```bash
pnpm --filter @inchkit/web add drizzle-orm better-sqlite3 zod
pnpm --filter @inchkit/web add -D drizzle-kit @types/better-sqlite3 vitest
```

给 `apps/web/package.json` 增加 `"test": "vitest run"`。使用 `createDb(":memory:")`，覆盖：

- 插入两期后 `countDraws === 2`；
- 重复 upsert 同一期号不增加行数，且更新号码；
- `getLatestDraws` 按日期/期号倒序；
- `getDrawsBefore` 游标分页不重复；
- `getAllDrawsAsc` 升序；
- `sync_state` 保存与读取。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/web test -- repository`
Expected: FAIL，找不到模块。

- [ ] **Step 3: 实现 schema、连接与 repository**

schema 按设计文档第 4 节：`draws`（`issue` 主键、`draw_date`、`reds` JSON、`blue`、`created_at`、`updated_at`）与 `sync_state`。

`createDb` 负责：

- 参数为空时使用 `process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "inchkit.db")`；
- 递归创建目录；
- 执行 `CREATE TABLE IF NOT EXISTS` 与 `draw_date` 索引；
- 返回 Drizzle 实例。

`upsertDraws` 使用 `INSERT ... ON CONFLICT(issue) DO UPDATE`；通过 `select` 区分新增与更新。

在 `next.config.ts` 中把 `better-sqlite3` 加入 `serverExternalPackages`，避免 Next.js 打包原生模块。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/web test -- repository`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/web
git commit -m "feat(web): add sqlite schema and draw repository"
```

---

### Task 5: 官网数据源与同步服务

**Files:**
- Create: `apps/web/lib/sync/source.ts`
- Create: `apps/web/lib/sync/sync.ts`
- Create: `apps/web/lib/sync/instance.ts`
- Test: `apps/web/lib/sync/source.test.ts`
- Test: `apps/web/lib/sync/sync.test.ts`

**Interfaces:**
- Consumes: `OfficialDrawResponse`、`normalizeDraws`、`Draw`、repository 函数
- Produces:
  - `type Fetcher = typeof fetch`
  - `fetchDrawPage(pageNo: number, pageSize: number, fetcher?: Fetcher): Promise<{ total: number; draws: Draw[] }>`
  - `type SyncResult = { ok: boolean; latestIssue: string | null; added: number; updated: number; error?: string }`
  - `type SyncService = { ensureFresh(force?: boolean): Promise<SyncResult> }`
  - `createSyncService(options: { db: Db; fetcher?: Fetcher; now?: () => number; ttlMs?: number; sleep?: (ms: number) => Promise<void> }): SyncService`
  - `getSyncService(): SyncService`（进程级单例）

- [ ] **Step 1: 写失败的 source 测试**

用假 `fetcher` 返回固定 JSON，覆盖：成功解析、`state !== 0` 报错、`result` 为空报错、字段缺失报错。

- [ ] **Step 2: 运行 source 测试确认失败**

Run: `pnpm --filter @inchkit/web test -- source`
Expected: FAIL。

- [ ] **Step 3: 实现 source**

请求地址与请求头按设计文档第 2 节；`pageSize` 默认 3000；用 Zod 校验响应结构；失败抛出带上下文的错误。

- [ ] **Step 4: 写失败的 sync 测试**

覆盖：

- 首次库为空：调用全量拉取并入库；
- 冷却期内：不调用 fetcher；
- 后续更新：只拉最新页；若最新页最早期号仍大于本地最新期号，继续翻页直到接上；
- 抓取失败：返回 `ok: false`，已有数据不变；
- 并发调用：fetcher 只被调用一次；
- 空响应：不清空数据。

- [ ] **Step 5: 运行 sync 测试确认失败**

Run: `pnpm --filter @inchkit/web test -- sync`
Expected: FAIL。

- [ ] **Step 6: 实现同步服务**

实现单飞 Promise、冷却判断、失败重试（最多 2 次，退避 2s/5s）、成功后更新 `sync_state`。测试中注入 `now`、`sleep` 与 `fetcher`，不依赖真实网络和真实等待。

- [ ] **Step 7: 运行测试确认通过**

Run: `pnpm --filter @inchkit/web test -- source sync`
Expected: PASS。

- [ ] **Step 8: 提交**

```bash
git add apps/web/lib/sync apps/web/lib/db
git commit -m "feat(web): sync official draws with cooldown and retry"
```

---

### Task 6: API 路由

**Files:**
- Create: `apps/web/app/api/draws/route.ts`
- Create: `apps/web/app/api/stats/route.ts`
- Create: `apps/web/app/api/sync/route.ts`
- Test: `apps/web/app/api/routes.test.ts`

**Interfaces:**
- Consumes: repository 函数、`computeStats`、`getSyncService`
- Produces:
  - `GET /api/draws?cursor=<issue>&limit=30` → `{ items: Draw[]; nextCursor: string | null }`
  - `GET /api/stats?range=30|50|100|all` → `StatsPayload`
  - `POST /api/sync` → `SyncResult`

- [ ] **Step 1: 写失败的 API 测试**

用内存数据库与 mock 同步服务，覆盖：

- `/api/draws` 默认 30 条、游标分页、`limit` 上限 100；
- `/api/stats` 合法区间、非法区间回退 30、`all`；
- `/api/sync` 成功与失败状态码。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/web test -- routes`
Expected: FAIL。

- [ ] **Step 3: 实现路由**

- `/api/draws`：读取 `cursor`、`limit`，返回 `items` 与 `nextCursor`。
- `/api/stats`：读取 `range`，非法值回退 `30`；`getAllDrawsAsc` 后调用 `computeStats`。
- `/api/sync`：调用 `ensureFresh(true)`，`ok: false` 时返回 502，否则 200。

所有路由设置 `export const dynamic = "force-dynamic"` 与 `export const runtime = "nodejs"`。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/web test -- routes`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/web/app/api
git commit -m "feat(web): add draws, stats and sync api routes"
```

---

### Task 7: 基础 UI 组件

**Files:**
- Create: `apps/web/components/ball.tsx`
- Create: `apps/web/components/latest-draw.tsx`
- Create: `apps/web/components/draw-row.tsx`
- Create: `apps/web/components/draw-list.tsx`
- Create: `apps/web/components/range-switcher.tsx`
- Modify: `apps/web/app/globals.css`（加入设计变量）
- Test: `apps/web/components/components.test.tsx`
- Create: `apps/web/vitest.config.ts`（jsdom + React Testing Library）

**Interfaces:**
- Produces:
  - `Ball({ value, color }: { value: string; color: "red" | "blue" })`
  - `LatestDraw({ draw }: { draw: Draw })`
  - `DrawRow({ draw }: { draw: Draw })`
  - `DrawList({ draws, onLoadMore, hasMore }: { draws: Draw[]; onLoadMore: () => void; hasMore: boolean })`
  - `RangeSwitcher({ value, onChange }: { value: StatsRange; onChange: (value: StatsRange) => void })`

- [ ] **Step 1: 安装测试依赖并写失败的组件测试**

```bash
pnpm --filter @inchkit/web add -D jsdom @testing-library/react @testing-library/jest-dom @vitejs/plugin-react
```

配置 `apps/web/vitest.config.ts` 使用 jsdom 环境。测试覆盖：`Ball` 显示两位数字与正确颜色类；`RangeSwitcher` 渲染 30/50/100/全部并回调；`DrawList` 渲染期号与号码、点击“加载更多”。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/web test -- components`
Expected: FAIL。

- [ ] **Step 3: 实现组件与全局样式**

按设计文档 8.1 设置 CSS 变量：`--bg`, `--card`, `--text`, `--muted`, `--red`, `--blue`。号码球 26px，红球 `#E11D48`、蓝球 `#2563EB`；卡片白色、圆角 18px、轻阴影。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/web test -- components`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/web/components apps/web/app/globals.css apps/web/vitest.config.ts
git commit -m "feat(web): add lottery display components"
```

---

### Task 8: 图表配置与 ECharts 组件

**Files:**
- Create: `apps/web/lib/chart-options.ts`
- Create: `apps/web/components/charts/echart.tsx`
- Create: `apps/web/components/charts/chart-panel.tsx`
- Create: `apps/web/components/chart-tabs.tsx`
- Test: `apps/web/lib/chart-options.test.ts`

**Interfaces:**
- Consumes: `StatsPayload`
- Produces:
  - `type ChartKind = "hot-cold" | "omission" | "sum" | "odd-even" | "big-small" | "zones" | "consecutive-repeat"`
  - `buildChartOption(kind: ChartKind, stats: StatsPayload): EChartsOption`
  - `ChartPanel({ kind, stats }: { kind: ChartKind; stats: StatsPayload })`
  - `ChartTabs({ value, onChange }: { value: ChartKind; onChange: (kind: ChartKind) => void })`

- [ ] **Step 1: 安装 ECharts 并写失败的图表配置测试**

```bash
pnpm --filter @inchkit/web add echarts
```

覆盖每种 `ChartKind`：返回对象包含 `series`，类型分别为 `bar` / `line`，数据长度符合号码数或期数；空数据不抛错。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/web test -- chart-options`
Expected: FAIL。

- [ ] **Step 3: 实现图表配置与组件**

- 冷热、遗漏：柱状图，横轴 33 个红球或 16 个蓝球。
- 和值、连号/重号：折线图，横轴期号。
- 奇偶、大小、三区：堆叠柱状图。
- 使用 `echarts` 的 `EChartsOption` 类型；`ChartPanel` 为客户端组件，在 `useEffect` 中 `await import("echarts")` 后初始化，避免服务端渲染访问 `window`，数据变化时 `setOption`。
- 图表不依赖窗口尺寸计算，使用 `resize` 监听。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm --filter @inchkit/web test -- chart-options`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/web/lib/chart-options.ts apps/web/components/charts apps/web/components/chart-tabs.tsx
git commit -m "feat(web): add echarts trend views"
```

---

### Task 9: 页面组装与同步状态

**Files:**
- Create: `apps/web/components/lottery-page.tsx`
- Create: `apps/web/lib/page-data.ts`
- Test: `apps/web/lib/page-data.test.ts`
- Modify: `apps/web/app/page.tsx`
- Modify: `apps/web/app/layout.tsx`
- Modify: `apps/web/app/globals.css`

**Interfaces:**
- Consumes: `LatestDraw`、`DrawList`、`RangeSwitcher`、`ChartTabs`、`ChartPanel`、`StatsPayload`、`Draw`
- Produces:
  - `buildInitialPageData(allAsc: Draw[], lastUpdated: number | null, syncError: string | null): { initialDraws: Draw[]; initialStats: StatsPayload; formattedUpdatedAt: string | null; syncError: string | null }`
  - `LotteryPage({ initialDraws, initialStats, lastUpdated, syncError, total }: { initialDraws: Draw[]; initialStats: StatsPayload; lastUpdated: number | null; syncError: string | null; total: number })`
  - `app/page.tsx` 服务端组件：`ensureFresh()` → 查询 → `computeStats` → 渲染

`formattedUpdatedAt` 使用 `Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", ... })` 生成。

- [ ] **Step 1: 写失败的页面数据测试**

抽出纯函数 `buildInitialPageData`（放在 `apps/web/lib/page-data.ts`），测试：返回最近 30 期、默认统计区间 30、最后更新时间格式化。页面组件本身用构建与手动验收覆盖。

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm --filter @inchkit/web test -- page-data`
Expected: FAIL。

- [ ] **Step 3: 实现页面数据与客户端页面**

服务端 `app/page.tsx`：

- `export const dynamic = "force-dynamic"`；
- 调用 `getSyncService().ensureFresh()`；
- 读取最近 30 期与全部升序数据；
- 调用 `computeStats(allAsc, 30)`；
- 传 `lastUpdated`（`sync_state.lastSuccessAt`）与 `syncError`。

客户端 `LotteryPage`：

- 区间切换：`fetch("/api/stats?range=" + range)`，更新图表，失败保留旧数据并提示；
- 图表切换：只切换本地 `ChartKind`；
- 加载更多：`fetch("/api/draws?cursor=...")`，追加列表；
- 同步失败：顶部提示 + “重试”按钮，调用 `POST /api/sync` 后 `router.refresh()`；
- 首屏无数据：空状态，不展示假号码。

- [ ] **Step 4: 应用视觉规范**

按设计文档 8.1 和视觉方案 B：浅灰背景、白色卡片、深色分段控件、红色/蓝色号码球、最大宽度 480px 居中、移动优先。

- [ ] **Step 5: 运行测试与构建**

Run: `pnpm --filter @inchkit/web test && pnpm --filter @inchkit/web build`
Expected: PASS 且构建成功。

- [ ] **Step 6: 提交**

```bash
git add apps/web
git commit -m "feat(web): assemble lottery page with sync states"
```

---

### Task 10: 端到端验收与文档收尾

**Files:**
- Modify: `README.md`（补充实际运行命令）
- Modify: `docs/features/lottery/README.md`（Phase 1 状态改为“已实现”）
- Modify: `docs/README.md`（索引状态）
- Modify: `AGENTS.md`（仅在流程有变化时）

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

- 首屏显示最新一期，号码与官网一致；
- 正常网络下首屏 ≤ 3 秒看到最新一期；
- 首次访问完成全量同步，刷新不重复插入；
- 区间 30/50/100/全部切换正常，单次切换 ≤ 1 秒；
- 七类图表均能显示，切换不整页刷新；
- 历史列表“加载更多”无重复；
- 断网或接口失败时仍显示缓存、最后更新时间与重试按钮；
- 手机宽度下无横向滚动。

- [ ] **Step 3: 更新文档状态与运行说明**

README 写明 `pnpm install`、`pnpm dev`、`pnpm test`、数据库文件位置。功能文档标记 Phase 1 已实现，并记录验证日期。

- [ ] **Step 4: 提交**

```bash
git add README.md docs
git commit -m "docs: mark lottery phase 1 as implemented"
```

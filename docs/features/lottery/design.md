# 双色球技术设计（Phase 1 / Phase 2 / Phase 3）

- **日期**：2026-12-02
- **状态**：Phase 1、Phase 2、Phase 3 均已实现
- **对应需求**：[Phase 1 需求](./requirements/phase-1.md)（已确认）、[Phase 2 需求](./requirements/phase-2.md)（已确认）、[Phase 3 需求](./requirements/phase-3.md)（已确认）

> 本文档回答“怎么做”。需求未确认前不进入实现；本文档确认后才产出实施计划并编码。

## 1. 设计目标

在手机优先的 Web 页面中稳定展示双色球历史开奖与常见走势图，数据来自官网，打开时按需同步；单机可运行，后续可平滑扩展到小程序等新前端。

## 2. 数据源验证结论

已于 2026-12-02 实际验证：

| 项目 | 结论 |
| --- | --- |
| 接口 | `GET https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice` |
| 参数 | `name=ssq&pageNo=1&pageSize=3000&systemType=PC` |
| 鉴权 | 无需登录、无 Cookie |
| 客户端 | **Node 服务端 `fetch` 可用**；`curl` 和普通 HTTP 客户端会被网宿 WAF 拦截 |
| 返回 | 单次请求返回全部 2096 期，耗时约 400ms |
| 数据范围 | 2013001（2013-01-01）至最新期；2003–2012 接口返回空 |
| 频率限制 | 短时间连续请求会失败，需要节流与重试 |
| 关键字段 | `code` 期号、`date` 开奖日期、`red` 红球逗号串、`blue` 蓝球 |
| 日期格式 | `2026-12-01(二)`，需要去掉星期后缀 |
| 号码格式 | `red: "02,14,19,21,24,27"`、`blue: "10"` |

请求头至少包含：

```text
User-Agent: Mozilla/5.0 ... Chrome/...
Referer: https://www.cwl.gov.cn/ygkj/wqkjgg/ssq/
Accept: application/json, text/plain, */*
Accept-Language: zh-CN,zh;q=0.9
```

注意：

- 不把 `curl` 作为抓取实现，也不要依赖浏览器自动化。
- 若接口行为变化，同步层需明确报错并保留缓存，不能静默写入空数据。
- `pageSize=3000` 是当前实测值；实现中仍以响应 `total` 校准，不假设固定条数。

## 3. 总体架构

```text
apps/web (Next.js, Node runtime)
  ├─ app/page.tsx                 服务端组件：触发同步 + 首屏数据
  ├─ app/api/draws/route.ts       历史列表分页
  ├─ app/api/stats/route.ts       走势统计（按区间）
  ├─ lib/sync/source.ts           官网请求与响应解析
  ├─ lib/sync/sync.ts             同步编排：单飞、冷却、重试、幂等
  └─ lib/db/                      SQLite + Drizzle

packages/core (纯 TypeScript)
  ├─ types.ts                     Draw、号码、区间等类型
  ├─ parse.ts                     官方记录 → Draw，含校验
  ├─ stats.ts                     七类走势统计
  └─ constants.ts                 红蓝球范围、三区/大小定义
```

依赖方向：`apps/web → packages/core`，反向不允许。`packages/core` 不依赖 React、Next.js、Node API、数据库。

## 4. 数据模型

### 4.1 draws

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `issue` | TEXT PK | 期号，如 `2026138` |
| `draw_date` | TEXT | 开奖日期，`YYYY-MM-DD` |
| `reds` | TEXT (JSON) | 6 个红球，升序，如 `["02","14","19","21","24","27"]` |
| `blue` | TEXT | 蓝球，两位字符串 |
| `created_at` | INTEGER | 首次入库时间（Unix ms） |
| `updated_at` | INTEGER | 最近更新时间（Unix ms） |

索引：`draw_date DESC`。

选择 JSON 存红球的原因：统计在 `packages/core` 中基于数组完成，Phase 1 数据量约 2000 行，无需为红球拆列；后续若需要 SQL 聚合再迁移。

### 4.2 sync_state

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `key` | TEXT PK | 固定 `ssq` |
| `last_attempt_at` | INTEGER | 最近一次尝试同步时间 |
| `last_success_at` | INTEGER | 最近一次成功同步时间 |
| `latest_issue` | TEXT | 最近一次成功同步到的最新期号 |
| `total_draws` | INTEGER | 最近一次成功同步后的总期数 |

### 4.3 校验规则（入库前）

- 期号为 7 位数字（当前官网格式）。
- 日期可解析且不晚于今天（允许当天开奖）。
- 红球恰好 6 个，均在 01–33，互不重复，按数值升序存储。
- 蓝球 1 个，在 01–16。
- 任何一条记录校验失败：整批同步失败，不写入部分数据。

## 5. 同步设计

### 5.1 触发时机

页面服务端渲染时调用 `ensureFresh()`：

1. 若 `last_success_at` 距今小于冷却时间（默认 5 分钟），直接读库。
2. 首次（库为空）：拉取全量（约 400ms），校验后按 `issue` upsert。
3. 之后：只拉取最近一页（30 期）并 upsert；若这一页最早一期仍比本地最新一期新，继续向前翻页，直到与本地数据接上，避免长时间未打开造成缺口。
4. 成功后更新 `sync_state`；失败则记录 `last_attempt_at`，保留旧数据并返回缓存。

短时间多次打开页面不会重复请求官网。后续可增加定时任务主动拉取，届时复用同一同步函数。

### 5.2 单飞与并发

- 进程内使用 Promise 单飞锁：同一时刻只允许一个同步任务。
- 其它请求等待同一个 Promise，避免并发抓取触发官网限流。
- 单实例部署即可满足个人使用；多实例部署不在 Phase 1 范围。

### 5.3 重试与节流

- 请求超时：10 秒。
- 失败重试最多 2 次，退避 2s、5s。
- 同步失败不抛出到页面，返回 `{ ok: false, data: 缓存 }`。
- 若接口返回 `state !== 0`、结果为空或字段异常，视为失败，不覆盖已有数据。

### 5.4 首次启动

首次访问时库为空，`ensureFresh()` 会同步全量（约 400ms）。若首次同步失败：

- 页面展示空状态、失败原因和“重试”按钮。
- 不写入占位或示例数据。

### 5.5 幂等

使用 SQLite `INSERT ... ON CONFLICT(issue) DO UPDATE`，只更新变化字段和 `updated_at`；重复同步不新增行。

## 6. 统计口径

所有统计在 `packages/core/stats.ts` 中实现，输入为按时间**升序**排列的 `Draw[]`，区间 `N` 表示“最近 N 期”；`all` 表示全部已入库期数。

| 图表 | 口径 |
| --- | --- |
| 红球冷热 | 区间内每个红球（01–33）出现次数；次数多者为热，少者为冷。输出 33 个计数。 |
| 蓝球冷热 | 区间内每个蓝球（01–16）出现次数。输出 16 个计数。 |
| 遗漏值 | 以区间最后一期（最新一期）为基准，某号码连续未出现的期数；最后一期出现则为 0。红球、蓝球分别计算。 |
| 和值走势 | 每期 6 个红球数值之和，范围 21–183；按时间升序输出折线数据。 |
| 奇偶比 | 每期红球中奇数个数（0–6），偶数为 `6 - 奇数个数`；按每期堆叠展示。 |
| 大小比 | 小号 01–16，大号 17–33；统计每期大号个数（0–6），小号为 `6 - 大号个数`。 |
| 三区分布 | 一区 01–11、二区 12–22、三区 23–33；统计每期三个区间的红球个数（合计 6）。 |
| 连号 | 同一期内红球存在相邻自然数时计入；统计每期相邻连号的对数（如 `05,06,07` 记 2 对）。 |
| 重号 | 与上一期红球重复的号码个数；区间第一期与区间外上一期比较（若有），否则为 0。 |

补充约定：

- 冷热、遗漏、三区等分布类图表按号码/区间聚合；和值、奇偶、大小、连号/重号按每期展示。
- 所有图表按时间从左到右由旧到新。
- 红球、蓝球分开统计，不混算。
- 统计结果只依赖传入的 `Draw[]`，不做数据库查询，便于单测与未来小程序复用。

## 7. 接口与数据流

### 7.1 首屏（服务端）

`app/page.tsx`：

1. `ensureFresh()` 同步（带冷却）。
2. 查询最近 30 期。
3. 计算默认区间（30 期）的走势数据。
4. 将最新一期、列表、图表数据传给客户端组件。

设置 `export const dynamic = "force-dynamic"`，避免构建期抓取和静态缓存导致数据过期。

### 7.2 历史列表

`GET /api/draws?cursor=<issue>&limit=30`

- 按 `draw_date DESC, issue DESC` 排序。
- 使用期号游标分页，返回 `{ items, nextCursor }`。
- `limit` 上限 100。

### 7.3 走势统计

`GET /api/stats?range=30|50|100|all`

- 服务端读取对应区间数据，调用 `packages/core` 计算。
- 返回各图表所需的精简数组，不返回原始期号明细。
- 区间参数非法时回退到 `30`。
- 统计结果可加短时内存缓存（同一区间 60 秒），避免重复计算。

### 7.4 手动刷新 / 重试

页面头部始终提供“刷新”按钮；首屏空状态或同步失败时也提供重试入口。点击后调用 `POST /api/sync` 强制同步一次（忽略冷却），成功后重新加载页面数据。`POST /api/sync` 同样受单飞锁保护。

## 8. 页面结构（手机优先）

```text
┌─────────────────────────┐
│ InchKit · 双色球         │  顶部标题 + 最后更新时间
├─────────────────────────┤
│ 最新一期                 │
│ 2026138  2026-12-01      │
│ ●02 ●14 ●19 ●21 ●24 ●27  ○10 │
├─────────────────────────┤
│ 走势                     │
│ [30期] [50期] [100期] [全部] │
│ [冷热] [遗漏] [和值] ...   │  图表类型切换
│ ┌─────────────────────┐ │
│ │      ECharts        │ │
│ └─────────────────────┘ │
├─────────────────────────┤
│ 历史开奖                 │
│ 2026137 ...   [加载更多]  │
└─────────────────────────┘
```

交互约定：

- 红球使用红色圆形号码，蓝球使用蓝色圆形号码。
- 图表类型与区间切换只更新图表区域，不整页刷新。
- 图表加载中展示骨架屏；失败展示重试按钮。
- 桌面端最大宽度限制，内容居中，不拉伸成超宽表格。

### 8.1 视觉规范（方案 B：清爽浅色工具）

| 项目 | 规范 |
| --- | --- |
| 页面背景 | `#F5F6F8` |
| 卡片背景 | `#FFFFFF` |
| 主文字 | `#0F172A` |
| 次文字 | `#64748B` |
| 弱文字 | `#94A3B8` |
| 分割线 | `#F1F5F9` / `#E9EDF3` |
| 红球 | `#E11D48` |
| 蓝球 | `#2563EB` |
| 选中态 / 主按钮 | `#0F172A` 背景 + 白字 |
| 卡片圆角 | 16–18px |
| 号码球 | 26px 圆形，白字加粗 |
| 卡片阴影 | `0 6px 18px rgba(15,23,42,.05)`，避免重投影 |
| 字体 | 系统字体栈（`-apple-system`、`PingFang SC` 等） |

布局规则：

- 内容区最大宽度 480px，桌面端居中，不横向拉伸。
- 页面分块顺序：标题栏 → 最新一期卡片 → 区间切换 → 走势图卡片 → 历史列表。
- 区间切换使用浅灰底分段控件（`#E9EDF3`），选中项深色（`#0F172A`）。
- 卡片之间留白 10–12px，页面左右内边距 16px。
- 不使用渐变和重装饰；靠留白、圆角和字号层级建立秩序。
- 图表颜色从红球/蓝球主色派生，弱化网格线，突出数据本身。

## 9. 图表实现

- 使用 ECharts，通过客户端组件动态导入，避免服务端渲染问题。
- 每个图表一个独立组件，统一接收 `range` 与数据；切换时更新 `option`。
- 移动端开启 `dataZoom`（仅内部缩放）或限制刻度密度，避免横轴标签重叠。
- 冷热/遗漏使用柱状图；和值、连号/重号使用折线图；奇偶、大小、三区使用堆叠柱状图。
- 颜色：红球系、蓝球系与页面主题一致；不依赖颜色区分唯一信息，需有文字/数值标注。

## 10. 目录结构

```text
inch-kit/
├── apps/web/
│   ├── app/
│   │   ├── page.tsx
│   │   ├── layout.tsx
│   │   └── api/{draws,stats,sync}/route.ts
│   ├── components/
│   │   ├── latest-draw.tsx
│   │   ├── draw-list.tsx
│   │   ├── range-switcher.tsx
│   │   └── charts/
│   ├── lib/{db,sync}/
│   └── package.json
├── packages/core/
│   ├── src/{types,parse,stats,constants}.ts
│   ├── test/
│   └── package.json
├── docs/
├── pnpm-workspace.yaml
└── package.json
```

## 11. 技术栈与依赖

| 用途 | 选择 |
| --- | --- |
| 运行时 | Node.js（长驻进程） |
| 框架 | Next.js App Router + React + TypeScript |
| 样式 | Tailwind CSS |
| 图表 | ECharts |
| 数据库 | SQLite（`better-sqlite3`）+ Drizzle ORM |
| 校验 | Zod（接口响应与入库校验） |
| 测试 | Vitest |

不引入 UI 组件库；Phase 1 页面元素少，Tailwind 直接实现，减少依赖。

## 12. 部署假设

- 采用**方案 A：SQLite 文件**，作为唯一的数据存储，不额外维护缓存文件。
- 需要**长驻 Node 进程**（本地机器、VPS 或 Docker），SQLite 文件放在应用可写的 `data/` 目录。
- 数据目录与数据库文件不提交到版本库。
- 后续可增加定时任务，复用同一同步函数主动拉取；Phase 1 不做。
- Phase 1 不针对无持久化文件系统的 Serverless 平台设计。

## 13. 测试策略

- `packages/core/parse`：正常记录、星期后缀、号码越界、红球重复、字段缺失。
- `packages/core/stats`：用构造数据验证七类口径、区间边界、空数据、单期数据。
- `lib/sync`：mock fetch 验证成功、失败、重试、单飞、幂等（重复同步不增行）。
- 数据源契约测试：使用保存的真实响应 fixture，不在 CI 中请求官网。
- 页面：Phase 1 后期补一个关键路径的端到端测试（首屏 → 切换区间 → 加载更多）。

## 14. 实施顺序

1. 初始化 pnpm workspace、Next.js、TypeScript、Tailwind、Vitest。
2. 实现 `packages/core` 的类型、解析、校验与测试。
3. 实现 SQLite schema、Drizzle 配置与同步层（含 mock 测试）。
4. 实现首屏最新一期与历史列表。
5. 实现七类统计与 `/api/stats`。
6. 实现图表组件与区间切换。
7. 空状态、失败回退、更新时间、手动重试。
8. 按验收标准逐项验证。

## 15. 待确认问题

| # | 问题 | 影响 | 状态 |
| --- | --- | --- | --- |
| 1 | ~~统计口径是否按第 6 节的定义执行？~~ | 已确认按常见定义执行 | 已确认 |
| 2 | ~~部署环境是否接受“长驻 Node + SQLite 文件”？~~ | 已确认采用方案 A | 已确认 |
| 3 | ~~首次同步全量、后续只拉最新？~~ | 已确认：首次全量，后续最新页 + 缺口回补 | 已确认 |
| 4 | ~~视觉样式与风格方向~~ | 已确认采用方案 B：清爽浅色工具 | 已确认 |

## 16. 变更记录

| 日期 | 变更 | 作者 |
| --- | --- | --- |
| 2026-12-02 | 创建技术设计草稿，记录接口验证结果、架构、数据模型、统计口径与实施顺序 | InchKit |
| 2026-12-02 | 确认统计口径、SQLite 方案与“首次全量 + 后续最新页回补”同步策略 | InchKit |
| 2026-12-02 | 确认视觉方案 B（清爽浅色工具），补充视觉规范，状态改为已确认 | InchKit |
| 2026-12-02 | Phase 1 实现并通过验收，状态改为已实现 | InchKit |

---

# Phase 2 技术设计：号码生成与选号

- **日期**：2026-12-02
- **状态**：已实现
- **对应需求**：[Phase 2 需求](./requirements/phase-2.md)（已实现）

## P2-1. 设计目标

在 `packages/core` 中实现纯函数、可复现、可测试的规则生成器；Web 只负责参数、展示、生成请求和选号持久化。生成策略决定抽样权重，约束条件统一过滤所有候选，展示指标只影响说明。

## P2-2. 架构

```text
packages/core
  ├─ generation/types.ts       参数、策略、约束、候选、指标类型
  ├─ generation/random.ts      可注入的伪随机数源
  ├─ generation/weights.ts     按策略计算权重
  ├─ generation/rules.ts       参数校验、约束校验
  ├─ generation/generator.ts   策略轮换、抽样、重试、去重
  └─ generation/explanation.ts 基于策略与指标生成说明

apps/web
  ├─ lib/db/schema.ts          picks 表（strategies/constraints/display_metrics）
  ├─ lib/db/picks.ts           picks 读写
  ├─ lib/api/generate-handler.ts
  ├─ lib/api/picks-handler.ts
  ├─ app/api/generate/route.ts
  ├─ app/api/picks/route.ts
  ├─ app/generate/page.tsx
  ├─ app/picks/page.tsx
  └─ components/generation/*
```

## P2-3. 核心类型

```ts
export type GenerationStrategy =
  | "hot"
  | "cold"
  | "omission"
  | "balanced"
  | "random";

export type ConstraintKey =
  | "sum"
  | "odd-even"
  | "big-small"
  | "zones";

export type DisplayMetric = "consecutive-repeat";

export type GenerationParams = {
  range: 30 | 50 | 100;
  count: 3 | 5 | 10;
  strategies: GenerationStrategy[];
  constraints: ConstraintKey[];
  displayMetrics: DisplayMetric[];
};

export type CandidateMetrics = {
  hotCold?: { red: NumberCount[]; blue: NumberCount[] };
  omissions?: { red: Omission[]; blue: Omission[] };
  sum?: number;
  oddEven?: { odd: number; even: number };
  bigSmall?: { big: number; small: number };
  zones?: [number, number, number];
  consecutiveRepeat?: { consecutive: number; repeat: number };
};

export type Candidate = {
  reds: string[];
  blue: string;
  strategy: GenerationStrategy;
  strategyLabel: string;
  metrics: CandidateMetrics;
  explanation: string;
};

export type GenerationResult = { candidates: Candidate[]; seed: number };
```

`STRATEGY_LABELS` 仍为：热号型 / 冷号型 / 遗漏型 / 均衡型 / 随机对照。

## P2-4. 随机数与可复现性

- 核心只接受注入的 `rng: () => number`，或在 `options.seed` 下由 `createSeededRng(seed)` 创建。
- 使用 mulberry32；相同 seed + 相同数据 + 相同参数必须得到相同候选。
- Web 层用 `crypto.randomInt(0, 2 ** 32)` 生成 seed，响应返回 seed。
- 测试全部使用固定 seed。

## P2-5. 生成策略权重

| 策略 | 红球/蓝球权重 |
| --- | --- |
| 热号型 | `1 + countInRange` |
| 冷号型 | `1 + (maxCount - countInRange)` |
| 遗漏型 | `1 + currentOmission` |
| 均衡型 | `sqrt(hotWeight * omissionWeight)` |
| 随机对照 | `1` |

- 策略是显式参数，不再由维度自动推导或降级。
- 加权抽样为无放回：红球 6 个，蓝球 1 个。

## P2-6. 约束条件

| 条件 | 校验 |
| --- | --- |
| 和值 | `80 <= sum <= 120` |
| 奇偶 | `2 <= oddCount <= 4` |
| 大小 | `2 <= bigCount <= 4`（大号 17–33） |
| 三区 | 每个区 `1 <= count <= 3` |

- 只有选中的约束条件才校验；多个条件为 AND 关系。
- `isCandidateValid(reds, blue, constraints)` 独立可测。
- 连号/重号只计算展示指标，不参与校验。

## P2-7. 生成算法

```ts
export function generateCandidates(
  draws: Draw[],
  params: GenerationParams,
  options?: { seed?: number; rng?: () => number; maxAttemptsPerCandidate?: number },
): GenerationResult;
```

流程：

1. 校验参数：range、count、strategies 非空且无重复、constraints/displayMetrics 合法且无重复。
2. 取区间数据，按策略计算权重。
3. 按 `params.strategies` 顺序循环选择策略；每个候选只使用一个策略。
4. 每个候选最多重试 5000 次：加权抽样 → 约束校验 → 同批去重。
5. 达到上限仍失败：抛出 `GenerationImpossibleError`，不放宽约束。
6. 生成指标与说明，返回候选和 seed。

## P2-8. 说明文本

说明必须来自实际计算，包含：

- 参考期数；策略标签由候选卡片头部展示，说明正文不重复写“策略：xxx”。
- 热号型/冷号型/均衡型：候选号码中的热号/冷号及出现次数。
- 遗漏型/均衡型：候选号码中的关键遗漏值。
- 选中的约束条件：实际和值、奇偶比、大小比、三区分布。
- 选中的展示指标：实际连号/重号数量。
- 不展开未选内容，不使用“预测”“必出”等词。

## P2-9. 数据库与迁移

`picks` 表字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | INTEGER PK | 自增 |
| `reds` | TEXT (JSON) | 6 个红球 |
| `blue` | TEXT | 蓝球 |
| `strategy` | TEXT | 策略 key |
| `target_issue` | TEXT | 目标期号，默认下一期；旧记录可为空 |
| `reference_range` | INTEGER | 30/50/100 |
| `strategies` | TEXT (JSON) | 本次生成策略 |
| `constraints` | TEXT (JSON) | 约束条件 |
| `display_metrics` | TEXT (JSON) | 展示指标 |
| `metrics` | TEXT (JSON) | 指标快照 |
| `explanation` | TEXT | 说明快照 |
| `status` | TEXT | Phase 2 固定 `pending` |
| `selected_at` | INTEGER | 选中时间 |
| `created_at` | INTEGER | 入库时间 |

- `(reds, blue)` 唯一索引。
- 预发布迁移：若检测到旧 `picks.dimensions`，增加新列、映射旧维度到新字段，再删除 `dimensions` 列；映射规则：`hot-cold` → `hot/cold`，`omission` → `omission`，同时存在时增加 `balanced`，始终增加 `random`；硬约束维度 → constraints；`consecutive-repeat` → displayMetrics。
- Phase 2 不存目标期号。

Repository：

```ts
export type PickRecord = {
  id: number;
  reds: string[];
  blue: string;
  strategy: string;
  targetIssue: string | null;
  referenceRange: number;
  strategies: GenerationStrategy[];
  constraints: ConstraintKey[];
  displayMetrics: DisplayMetric[];
  metrics: CandidateMetrics;
  explanation: string;
  status: "pending";
  selectedAt: number;
  createdAt: number;
};

export function savePicks(db: Db, candidates: Candidate[], params: GenerationParams, now?: number): { saved: PickRecord[]; duplicates: number };
export function listPicks(db: Db): PickRecord[];
export function deletePick(db: Db, id: number): boolean;
```

## P2-10. API

```text
POST /api/generate
  body: { range, count, strategies, constraints, displayMetrics }
  200:  { candidates, seed, targetIssue }
  422:  { error: "generation_impossible" | "invalid_params", message }

POST /api/picks
  body: { candidates, params, targetIssue }
  200:  { saved, duplicates }
  422:  { error: "invalid_candidate" | "invalid_params", message }

GET /api/picks
  200:  { items: PickRecord[] }

DELETE /api/picks?id=<id>
  200:  { deleted: boolean }
```

- 服务端重新校验候选号码与选中的约束条件。
- 生成与保存共用 core 类型和校验函数。

## P2-11. 页面与导航

```text
/          走势
/generate  生成
/picks     我的
```

参数区三组：

1. **生成策略**：热号型、冷号型、遗漏型、均衡型、随机对照；多选，至少一个；默认全选。
2. **约束条件**：和值、奇偶、大小、三区；多选，可为空；默认和值。
3. **展示指标**：连号/重号；默认关闭。

参数区可折叠：默认展开；生成成功后自动折叠为摘要栏（近 N 期 · N 组 · N 策略 · 约束摘要），摘要栏提供“展开参数”和“重新生成”；生成失败保持展开。展开态右上角提供“规则说明”按钮，打开底部弹层：

- 策略：热号型、冷号型、遗漏型、均衡型、随机对照各自的权重含义。
- 约束：和值 80–120、奇数 2–4、大号 2–4、三区每区 1–3。
- 展示指标：连号/重号只展示，不参与生成或过滤。
- 底部补充：多个策略按顺序循环，多个约束同时生效。

候选按策略顺序生成并循环。未勾选任何候选时，不显示底部确认栏，列表顶部提示“勾选后可保存”；勾选至少 1 组后才出现“已选 N 组 + 确定选择”操作栏。操作栏停靠在底部标签栏上方，与标签栏放在同一个固定底部容器中，整条宽度、无左右边距、无悬浮卡片圆角，并显示“目标期号：YYYYNNN”。保存后清空勾选，确认栏随之隐藏；使用底部悬浮的短宽度浅色 toast：成功绿色 ✓、重复琥珀色 !、失败红色 !，约 2.5 秒自动消失；避免与深色主按钮混淆，也避免顶部静态提示在滚动后不可见。

我的页展示策略、参考区间、说明、选中时间和“待开奖”状态；删除需二次确认。

## P2-12. 测试策略

- 参数：空策略、非法策略/约束、重复项、空约束允许。
- 策略顺序：单策略全部相同；多策略按顺序循环；10 组不重复。
- 每策略权重生效；约束只校验选中的条件；展示指标只影响说明。
- 说明中的指标与号码一致。
- 无解抛 `GenerationImpossibleError`。
- picks：保存、重复、列表、删除、旧表迁移。
- API：参数校验、成功、无解、重复、非法候选。
- UI：策略/约束/展示切换、空策略禁用、候选勾选、保存提示、删除确认。

## P2-13. 实施顺序

1. core 类型、参数校验、约束校验、迁移后的测试。
2. 策略轮换、生成、说明。
3. picks schema/migration/repository。
4. API 更新。
5. 参数区与生成页更新。
6. 我的页更新。
7. 全量验收与文档收尾。

## P2-14. 待确认问题

| # | 问题 | 影响 | 状态 |
| --- | --- | --- | --- |
| 1 | 默认策略是否保持全选？ | 默认候选 | 本设计采用全选 |
| 2 | 默认约束是否仅和值？ | 默认候选 | 本设计采用和值 |
| 3 | 期号匹配方式 | Phase 3 | 留到 Phase 3 |

## P2-15. 变更记录

| 日期 | 变更 | 作者 |
| --- | --- | --- |
| 2026-12-02 | 创建 Phase 2 技术设计草稿 | InchKit |
| 2026-12-02 | 确认均衡权重、重试上限与说明快照，Phase 2 设计状态改为已确认 | InchKit |
| 2026-12-02 | Phase 2 实现并通过验收，状态改为已实现 | InchKit |
| 2026-12-02 | 将评估维度拆分为生成策略、约束条件、展示指标；更新类型、数据库、API 与页面设计 | InchKit |
| 2026-12-02 | 完成策略/约束拆分修订，picks 表迁移与页面更新通过验收 | InchKit |
| 2026-12-02 | 新增 target_issue 字段与下一期计算，确认栏和我的页展示目标期号 | InchKit |

---

# Phase 3 技术设计：开奖比对与中奖结果展示

- **日期**：2026-12-16
- **状态**：已实现
- **对应需求**：[Phase 3 需求](./requirements/phase-3.md)（已实现）

## P3-1. 设计目标

在不改动 `picks` 表结构的前提下，按 `targetIssue` 关联 `draws` 表，由 `packages/core` 的纯函数实时判定中奖等级与命中详情，并在“我的”页展示。结果唯一来源是开奖数据，开奖数据更新后结果自动一致。

## P3-2. 方案取舍

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| A. 读取时实时判定 | 采用 | 单一事实来源，无迁移和重算问题；个人数据量下开销可忽略 |
| B. 同步时写回 picks 结果字段 | 不采用 | 需迁移并维护两处状态，数据修正时需重算 |
| C. 实时判定 + 结果快照 | 不采用 | 当前没有不可变快照需求，增加复杂度 |

## P3-3. 核心逻辑（`packages/core`）

新增 `winning.ts`（通过 `index.ts` 导出）：

```ts
export type PrizeLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type WinningNumbers = {
  reds: string[];
  blue: string;
};

export type DrawMatch = {
  level: PrizeLevel | null; // null 表示未中奖
  redHits: string[];        // 命中的红球，按候选号码升序
  redHitCount: number;
  blueHit: boolean;
};

export function judgeDraw(pick: WinningNumbers, draw: WinningNumbers): DrawMatch;
```

规则：

- `redHitCount` = 候选红球与开奖红球的交集个数；`blueHit` = 蓝球是否相等。
- 等级映射集中实现，遵循 Phase 3 需求第 4 节官方规则表。
- 纯函数，不读数据库、不判断期号；期号关联由调用方完成。
- 不抛异常处理业务分支；输入合法性由现有号码校验与入库校验保证，测试覆盖 7 红蓝组合边界。

命中展示模型（Web 层视图类型，不写入数据库）：

```ts
export type PickResult =
  | { status: "no-target" }
  | { status: "pending"; targetIssue: string }
  | {
      status: "settled";
      targetIssue: string;
      match: DrawMatch;
      draw: { issue: string; drawDate: string; reds: string[]; blue: string };
    };
```

## P3-4. 数据访问与 API

数据库无需迁移，不改 `picks` 表结构。

- `apps/web/lib/db/picks.ts`：
  - 新增 `listPicksWithResults(db): PickRecordWithResult[]`，查询 picks 并按 `targetIssue` 关联 `draws.issue`；`targetIssue` 为空 → `no-target`；无对应开奖 → `pending`；否则调用 `judgeDraw` 得到 `settled`。
  - 保留 `listPicks` 作为基础查询，或让前者复用其排序（`selectedAt DESC, id DESC`）。
- `GET /api/picks` 返回 `items: PickRecordWithResult[]`（在原记录字段上增加 `result`）。
- `DELETE /api/picks?id=` 不变。
- 结果在每次读取时计算，不写入数据库。

## P3-5. 页面与同步

`app/picks/page.tsx`：

1. `await connection()`。
2. 调用 `getSyncService().ensureFresh()`：复用冷却、单飞、重试与失败回退缓存。
3. 读取 `listPicksWithResults(db)` 与 `sync_state.lastSuccessAt`、同步结果错误信息。
4. 将 `initialPicks`、`lastUpdated`、`syncError` 传给客户端组件。

`components/picks/`：

- `PicksPage`：顶部展示最近更新时间；同步失败时展示明确提示，但保留缓存结果；仍支持删除。
- `PickCard`：按 `result.status` 渲染：
  - `no-target`：弱化显示“目标期号未指定”，不显示中奖状态。
  - `pending`：琥珀色“待开奖”标签。
  - `settled`：中奖显示“一等奖”至“六等奖”标签，未中奖显示灰色“未中奖”标签；展示开奖期号、开奖日期、开奖号码；所选号码中命中的红球/蓝球有文字可辨的命中标记（如“中”角标或描边，不只依赖颜色）；命中说明如“命中 3 红 + 1 蓝 · 五等奖”或“命中 2 红，蓝球未命中”。
- 保持 Phase 1 / Phase 2 浅色视觉规范与 480px 最大宽度。

## P3-6. 测试策略

- `packages/core/test/winning.test.ts`：
  - 全部等级条件：一至六等奖的每种命中组合（尤其四、五、六等奖的多条件）。
  - 未中奖边界：如 3 红 0 蓝、2 红 0 蓝、0 红 0 蓝。
  - `redHits` 内容与顺序、`redHitCount`、`blueHit` 正确；号码顺序不影响结果。
- `apps/web/lib/db/picks.test.ts`：
  - 无目标期号 → `no-target`；有目标期号无开奖 → `pending`；有开奖 → `settled`；中奖与未中奖。
  - 开奖数据更新后重新读取结果变化。
  - 列表仍按选中时间倒序。
- `apps/web/lib/api/picks-route.test.ts`：GET 返回含 `result` 的记录；无开奖期不误判。
- `apps/web/components/picks/picks.test.tsx`：
  - 待开奖、未中奖、中奖等级与命中说明、命中标记、无目标期号、同步失败提示。
- `apps/web/app/picks/page.tsx` 同步调用可用现有 mock 方式或 handler 测试覆盖（复用 sync service 单测；页面按关键路径验证）。

## P3-7. 实施顺序

1. 实现 `packages/core` 中奖规则与单元测试。
2. 实现 `listPicksWithResults` 及数据库测试。
3. 更新 `GET /api/picks` 与接口测试。
4. 更新“我的”页：同步触发、更新时间/失败提示、卡片结果与命中标记、组件测试。
5. 全量验证（typecheck、lint、test），更新文档状态与索引。

## P3-8. 待确认问题

| # | 问题 | 影响 | 状态 |
| --- | --- | --- | --- |
| 1 | ~~结果实时判定还是持久化？~~ | 数据一致性 | 已确认：实时判定（方案 A） |
| 2 | ~~是否展示命中细节？~~ | 卡片展示 | 已确认：展示等级与命中细节 |
| 3 | ~~“我的”页打开时自动同步开奖数据~~ | 数据新鲜度 | 已确认：复用 `ensureFresh()` |

## P3-9. 变更记录

| 日期 | 变更 | 作者 |
| --- | --- | --- |
| 2026-12-16 | 创建 Phase 3 技术设计草稿：实时判定、API 与页面更新 | InchKit |
| 2026-12-16 | 确认 Phase 3 设计，状态改为已确认 | InchKit |
| 2026-12-16 | Phase 3 实现并通过验证，状态改为已实现 | InchKit |

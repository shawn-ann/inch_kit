# 双色球

InchKit 的第一个工具。围绕双色球历史开奖数据，提供查询、走势观察，并逐步扩展到号码生成与购彩跟踪。

## 路线

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| Phase 1 | 抓取并展示历史开奖，提供常见趋势图表 | 已实现（2026-12-02 验收） |
| Phase 2 | 按规则生成候选、选号并保存待开奖记录 | 已实现（2026-12-02 验收） |
| Phase 3 | 已保存号码开奖后自动比对并展示中奖结果 | 已实现（2026-12-16） |

## 文档

- [Phase 1 需求](./requirements/phase-1.md)（已确认）
- [技术设计（Phase 1 / Phase 2 / Phase 3）](./design.md)（Phase 1 / Phase 2 / Phase 3 均已实现）
- [Phase 1 实施计划](../../superpowers/plans/2026-12-02-inchkit-lottery-phase-1.md)（已执行）
- [Phase 2 需求](./requirements/phase-2.md)（已实现）
- [Phase 3 需求](./requirements/phase-3.md)（已实现）
- 关键决策记录：按需创建 `decisions.md`

## 约束

- 仅使用中国福利彩票官网的公开数据。
- 号码生成只作娱乐参考，不承诺中奖。
- 当前阶段不涉及账号、支付或代购。

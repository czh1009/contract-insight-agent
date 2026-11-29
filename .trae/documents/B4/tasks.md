# B4 任务清单

> 规格：`.trae/documents/B4/spec.md`
> 执行原则：一次一项；每项完成后立即跑对应验证；全部完成后回写状态。

## 任务

- [x] T1 扩展规则契约
  - 改 `rules/index.ts`：新增 `BudgetPlan`、`relatedClaims`、`organizationTaxId`、`budget`、拆单阈值；`SUPPORTED_CHECK_NAMES` 扩到 10；`RULE_FUNCTIONS` 登记新规则。
  - 验证：`cd packages/session-tools-core && bun run typecheck`（PASS）。

- [x] T2 实现 5 个新规则
  - 新增 `rules/duplicate.ts`、`rules/split-order.ts`、`rules/fake-invoice.ts`、`rules/budget.ts`、`rules/cross-project.ts`。
  - 验证：typecheck PASS；dataset 逐条运行通过。

- [x] T3 扩展输入加载
  - 改 `review/verdict.ts`：`loadClaimReviewInput` 加载 `relatedClaims` 与 `organizationTaxId`。
  - 验证：typecheck PASS。

- [x] T4 扩展 fixtures
  - `fixtures/claims.json` 新增 CLM-0004..CLM-0012。
  - `fixtures/invoices.json` 新增 INV-0006..INV-0013。
  - `fixtures/contracts.json` 新增 CT-0002..CT-0006。
  - 验证：schema fixtures 测试 PASS；connectors 测试 PASS。

- [x] T5 修既有测试期望
  - `connectors.test.ts`：总量 11、分页第二页 2 条、`nextCursor='4'`、`EMP-1001` 3 条、发票日期窗口 3 条。
  - `check-claim.test.ts`：默认 10 项；非法检查名改 `unknown_check`。
  - 重新生成 `__tests__/fixtures/expected-checks.json`。
  - 验证：`bun test packages/session-tools-core/src/domains/finance-expense` PASS。

- [x] T6 创建 A09 数据集
  - 新增 `eval/dataset/{duplicate,split,fake-invoice,over-budget,cross-project}.jsonl`，每文件 8 行。
  - 新增 `eval/dataset/README.md`。
  - 验证：`__tests__/dataset.test.ts` 4 pass。

- [x] T7 实现 A10 指标与门禁
  - 新增 `eval/metrics.ts`、`eval/gate.ts`。
  - 新增 `__tests__/benchmark.test.ts`。
  - 验证：Gate `passed=true`；连续 3 次一致；`dataset=synthetic`。

- [x] T8 实现 A11 Reviewer
  - 新增 `review/reviewer.ts`、`__tests__/reviewer.test.ts`。
  - 验证：单侧证据 / 完整证据 / 结论不一致 / fail 无证据 四类用例通过。

- [x] T9 全量验证
  - `cd packages/session-tools-core && bun run typecheck`（PASS）。
  - `bun test packages/session-tools-core/src/domains/finance-expense`（89 pass / 0 fail）。
  - `bun test packages/session-tools-core/src`（177 pass / 1 fail；既有 Windows 路径断言）。

- [x] T10 回写状态
  - `feature_list.json` B4 = done。
  - `progress.md`、`session-handoff.md`。
  - 规格书 §7.3 B4 行。
  - 规划文档 A09/A10/A11 与 B4 行。

## 验收出口

- [x] typecheck 通过。
- [x] 领域单测全部通过。
- [x] Gate 连续 3 次一致。
- [x] Reviewer 四类用例通过。
- [x] 状态文件与规格书已回写。

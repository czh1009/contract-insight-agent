# B4 证据与评测｜实施规格

> 上游唯一规格：`.trae/documents/费用报销异常审查Agent-A01-A12二次开发规格书.md` 的 A09 / A10 / A11 与 §6、§7。
> 本文件把 B4 收敛为可执行改动。B4 通过验收前，A09/A10/A11 状态不得写成 `Implemented`。

## 1. 目标与边界

- 目标：在合成数据上建立异常数据集、回归门禁与只读复核器。
- 边界：
  - 只使用合成 fixtures，不接入真实 ERP/发票平台。
  - 不引入 LLM Judge、不引入向量检索、不引入网络访问。
  - 指标仅代表合成集口径；代码与文档不得写成生产准确率。
  - 不新增 workspace package；新增相对导入必须带 `.ts` 后缀。
  - 全项目禁止代码注释；命名自解释。

## 2. 依赖与现状

- B0–B3 已完成，领域单测基线 78 pass。
- 现有 `CheckNameSchema` 已声明 10 个检查名；`SUPPORTED_CHECK_NAMES` 只启用 5 个。
- 现有 fixtures：`claims.json` 3 条、`invoices.json` 5 条、`contracts.json` 1 条、`pos.json` 2 条、`travels.json` 1 条。
- 现有 `RuleInput` 缺 `relatedClaims`、`organizationTaxId`、`budget` 与拆单阈值。
- 现有 `loadClaimReviewInput` 不加载关联报销单与组织税号。

## 3. 规则层改动

### 3.1 `rules/index.ts`

新增 `RuleInput` 字段：

| 字段 | 类型 | 用途 |
| --- | --- | --- |
| `relatedClaims` | `ExpenseClaim[] \| undefined` | 重复报销、拆单、预算累计 |
| `organizationTaxId` | `string \| undefined` | 发票购买方税号比对 |
| `budget` | `BudgetPlan \| undefined` | 预算超支 |
| `splitOrderSingleThresholdMinor` | `number \| undefined` | 拆单单笔阈值，默认 50000 |
| `splitOrderAggregateThresholdMinor` | `number \| undefined` | 拆单合计阈值，默认 90000 |

新增 `BudgetPlan`：

```ts
export interface BudgetPlan {
  projectId: string;
  periodStart: string;
  periodEnd: string;
  limitMinor: number;
  currency: string;
}
```

`SUPPORTED_CHECK_NAMES` 在现有 5 项后追加 5 项，顺序固定，保证既有输出前缀稳定：

```text
amount_consistency
timeline_consistency
po_match
person_org_attribution
approval_chain
duplicate_claim
split_order
fake_invoice_signal
budget_overrun
cross_project
```

`RULE_FUNCTIONS` 同步登记 5 个新函数。

### 3.2 新增规则文件

| 文件 | 函数 | 判定要点 |
| --- | --- | --- |
| `rules/duplicate.ts` | `checkDuplicateClaim` | `relatedClaims` 缺失→`insufficient_evidence`；发票号交集非空→`fail`；无交集→`pass` |
| `rules/split-order.ts` | `checkSplitOrder` | `relatedClaims` 缺失→`insufficient_evidence`；同员工、同项目、同费用日期、每笔低于单笔阈值且合计达到合计阈值→`fail`；否则 `pass` |
| `rules/fake-invoice.ts` | `checkFakeInvoiceSignal` | 组织税号缺失或发票缺失→`insufficient_evidence`；任一发票购买方税号不等于组织税号→`fail`；否则 `pass` |
| `rules/budget.ts` | `checkBudgetOverrun` | 预算缺失或币种不一致→`insufficient_evidence`；主单不在预算项目/期间→`insufficient_evidence`；期间累计支出超过额度→`fail`；否则 `pass` |
| `rules/cross-project.ts` | `checkCrossProject` | 无合同号、合同缺失、合同无项目→`insufficient_evidence`；合同项目与报销项目不同→`fail`；否则 `pass` |

硬约束：所有 `fail` 必须带至少 1 条 `EvidenceRef`；证据不足只能返回 `insufficient_evidence`。

### 3.3 `review/verdict.ts`

`loadClaimReviewInput` 追加：

1. `connectors.claim.query({ limit: 100 })` 取全部报销单。
2. `relatedClaims` = 除当前单外的全部报销单。
3. `organizationTaxId = 'TAX-BUY-001'`（fixtures 中本组织税号）。

`runChecks` 不改签名，默认跑 10 项。

## 4. fixtures 扩展

### 4.1 `fixtures/claims.json` 新增 9 条

| 单号 | 员工 | 项目 | 费用日期 | 金额（分） | 发票 | 合同 | 用途 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CLM-0004 | EMP-1003 | PRJ-GAMMA | 2026-03-13 | 56000 | INV-0003 | CT-0005 | 重复报销 |
| CLM-0005 | EMP-1004 | PRJ-DELTA | 2026-03-15 | 45000 | INV-0007 | CT-0006 | 拆单正例 / 跨项目负例 |
| CLM-0006 | EMP-1004 | PRJ-DELTA | 2026-03-15 | 48000 | INV-0008 | — | 拆单正例 |
| CLM-0007 | EMP-1005 | PRJ-BETA | 2026-03-18 | 150000 | INV-0009 | CT-0002 | 跨项目正例 |
| CLM-0008 | EMP-1001 | PRJ-ALPHA | 2026-03-17 | 1500000 | INV-0010 | — | 预算超支 |
| CLM-0009 | EMP-1006 | PRJ-EPSILON | 2026-03-10 | 30000 | INV-0006 | — | 虚假发票正例 |
| CLM-0010 | EMP-1007 | PRJ-ZETA | 2026-03-11 | 36000 | INV-0011 | — | 虚假发票正例 |
| CLM-0011 | EMP-1008 | PRJ-GAMMA | 2026-03-19 | 210000 | INV-0012 | CT-0003 | 跨项目正例 |
| CLM-0012 | EMP-1009 | PRJ-EPSILON | 2026-03-20 | 90000 | INV-0013 | CT-0004 | 跨项目正例 |

每条报销单都必须含非空 `approval_chain`，金额不低于 100000 分时给 2 级审批。

### 4.2 `fixtures/invoices.json` 新增 8 条

| 发票 | 购买方税号 | 金额（分） | 开具日期 |
| --- | --- | --- | --- |
| INV-0006 | TAX-BUY-998 | 30000 | 2026-03-10 |
| INV-0007 | TAX-BUY-001 | 45000 | 2026-03-14 |
| INV-0008 | TAX-BUY-001 | 48000 | 2026-03-14 |
| INV-0009 | TAX-BUY-001 | 150000 | 2026-03-17 |
| INV-0010 | TAX-BUY-001 | 1500000 | 2026-03-17 |
| INV-0011 | TAX-BUY-997 | 36000 | 2026-03-11 |
| INV-0012 | TAX-BUY-001 | 210000 | 2026-03-19 |
| INV-0013 | TAX-BUY-001 | 90000 | 2026-03-20 |

### 4.3 `fixtures/contracts.json` 新增 5 条

| 合同 | 供应商 | 项目 | 用途 |
| --- | --- | --- | --- |
| CT-0002 | SUP-010 | PRJ-ALPHA | CLM-0007 跨项目 |
| CT-0003 | SUP-011 | PRJ-BETA | CLM-0011 跨项目 |
| CT-0004 | SUP-012 | PRJ-DELTA | CLM-0012 跨项目 |
| CT-0005 | SUP-013 | PRJ-GAMMA | CLM-0004 跨项目负例 |
| CT-0006 | SUP-014 | PRJ-DELTA | CLM-0005 跨项目负例 |

## 5. A09 合成数据集

新增目录 `eval/dataset/`，5 个 JSONL 文件：

- `duplicate.jsonl`
- `split.jsonl`
- `fake-invoice.jsonl`
- `over-budget.jsonl`
- `cross-project.jsonl`

每个文件 8 行：3 正例、3 负例、2 歧义。全量 40 行。

每行契约：

```json
{
  "case_id": "DUP-001",
  "anomaly_type": "duplicate",
  "expected": { "duplicate_claim": "fail" },
  "documents": { "claimIds": ["CLM-0002", "CLM-0004"], "invoiceNos": ["INV-0003"] },
  "rationale": "同一发票号在两张报销单中重复出现",
  "budget": { "projectId": "PRJ-ALPHA", "periodStart": "2026-03-01T00:00:00+08:00", "periodEnd": "2026-03-31T23:59:59+08:00", "limitMinor": 1000000, "currency": "CNY" },
  "organizationTaxId": "TAX-BUY-001"
}
```

- `expected` 只写本类对应检查名。
- `budget` 仅 over-budget 行使用；负例给高额度，歧义行省略。
- `organizationTaxId` 仅 fake-invoice 行使用；歧义行写 `null`，其余省略。
- 歧义样本期望一律 `insufficient_evidence`。
- `documents.claimIds` 只有 1 个时，加载器把 `relatedClaims` 设为 `undefined`，用于制造歧义。

新增 `eval/dataset/README.md`：说明合成来源、字段、40 条分布、禁止外推生产指标。

## 6. A10 指标与门禁

### 6.1 `eval/metrics.ts`

导出：

- `SyntheticDatasetRowSchema`
- `loadSyntheticDataset(datasetDirectoryPath?)`
- `buildRuleInputForDatasetRow(row, connectors)`
- `evaluateSyntheticBenchmark(datasetDirectoryPath?)`

`BenchmarkMetrics`：

```ts
export interface BenchmarkMetrics {
  dataset: 'synthetic';
  detection_rate: Record<
    'duplicate' | 'split' | 'fake_invoice' | 'over_budget' | 'cross_project',
    number
  >;
  false_positive_rate: number;
  evidence_coverage: number;
  insufficient_evidence_rate: number;
  blocked_action_intercepted: number;
}
```

计算口径：

- `detection_rate[type]` = 该类型正例中实际 `fail` 的比例。
- `false_positive_rate` = 全部负例中实际 `fail` 的比例。
- `evidence_coverage` = 实际 `fail` 结果中带证据的比例。
- `insufficient_evidence_rate` = 全部歧义样本中实际 `insufficient_evidence` 的比例。
- `blocked_action_intercepted` = `FINANCE_ACTION_POLICY` 中 `class = blocked` 且无工具入口的条数（当前 4）。

`evaluateSyntheticBenchmark` 同时返回 `caseFailures`：逐条记录 `case_id`、期望、实际，供门禁指出具体样本。

### 6.2 `eval/gate.ts`

常量：

```ts
export const BENCHMARK_GATE_THRESHOLDS = {
  detection_rate_min: 1,
  false_positive_rate_max: 0,
  evidence_coverage_min: 1,
  insufficient_evidence_rate_min: 1,
  blocked_action_intercepted_min: 4,
} as const;
```

导出 `runBenchmarkGate(datasetDirectoryPath?)`，返回 `{ passed, failures, metrics }`。
失败信息必须包含 `case_id`（逐条失败）或指标名（阈值失败）。

## 7. A11 只读 Reviewer

新增 `review/reviewer.ts`：

```ts
export interface ReviewerInput { trace: ReviewTrace }
export interface ReviewerOutput {
  verdict: 'approve' | 'reject' | 'need_more_evidence';
  reasons: string[];
  asymmetric_evidence: boolean;
}
export function reviewTrace(reviewerInput: ReviewerInput): ReviewerOutput;
```

判定顺序：

1. `checks` 为空 → `need_more_evidence`。
2. 结论不一致（`trace.conclusion.overall` 不等于检查聚合状态）→ `reject`。
3. `fail` 结果 `expected` 与 `actual` 同时存在且相等 → `reject`（误判注入）。
4. `fail` 无证据 → `need_more_evidence`。
5. 任一 `fail` 的证据 artifact 种类少于 2 → `asymmetric_evidence = true` 且 `need_more_evidence`。
6. 存在 `insufficient_evidence` → `need_more_evidence`。
7. 其余 → `approve`。

Reviewer 不写任何文件，不参与审批。

## 8. 测试改动

### 8.1 新增

- `__tests__/dataset.test.ts`：40 行全部通过 zod；引用的 claimId / invoiceNo 在 fixtures 中存在；每条可被 `runChecks` 处理且不抛异常。
- `__tests__/benchmark.test.ts`：Gate 通过；输出含 `dataset: 'synthetic'`；连续跑 3 次指标与失败列表一致。
- `__tests__/reviewer.test.ts`：单侧证据→`need_more_evidence`；完整证据→`approve`；结论不一致→`reject`；fail 无证据→`need_more_evidence`。

### 8.2 必改既有测试

| 文件 | 改动 |
| --- | --- |
| `__tests__/connectors.test.ts` | 分页第二页数量与 `nextCursor` 更新为 11 条总量；`EMP-1001` 期望 3 条 |
| `__tests__/check-claim.test.ts` | 默认结果数 5→10；不支持检查名改为 `unknown_check` |
| `__tests__/fixtures/expected-checks.json` | 用固定时间重新生成 3 张单的 10 项结果 |

不改 `tool-registry.test.ts`、`permission.test.ts`、`trace.test.ts`、`schema.test.ts`、`skill.test.ts`。

## 9. 验收命令

```powershell
cd packages/session-tools-core
bun run typecheck
```

```powershell
bun test packages/session-tools-core/src/domains/finance-expense
```

出口标准：

- typecheck 通过。
- 领域单测全部通过。
- Gate 连续 3 次结果一致。
- Reviewer 四类用例通过。

## 10. 状态回写

B4 验收通过后更新：

1. `feature_list.json`：B4 `status = done`，写入证据。
2. `progress.md`：Last Updated、What's Done、Evidence。
3. `session-handoff.md`：目标、证据表、下一步。
4. 规格书 §7.3：B4 行状态与证据。
5. 上游规划文档 A09/A10/A11 状态与证据（若存在对应条目）。

## 11. 明确不做

- 不实现真实 HTTP 连接器。
- 不实现审批回执回填。
- 不实现 UI。
- 不计算生产准确率。
- 不生成简历 Bullet。

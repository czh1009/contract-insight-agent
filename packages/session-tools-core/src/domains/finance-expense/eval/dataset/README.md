# 合成异常数据集（A09）

## 来源

本目录全部为合成数据。所有 `documents.claimIds` 与 `documents.invoiceNos` 直接引用 `../../fixtures` 中的单据。数据集不包含真实业务记录。

## 文件

| 文件 | 异常类型 | 样本数 |
| --- | --- | --- |
| `duplicate.jsonl` | 重复报销 | 8 |
| `split.jsonl` | 拆单 | 8 |
| `fake-invoice.jsonl` | 虚假发票信号 | 8 |
| `over-budget.jsonl` | 预算超支 | 8 |
| `cross-project.jsonl` | 跨项目归集 | 8 |

每个文件包含 3 条正例、3 条负例、2 条歧义样本。全量 40 条。

## 字段

| 字段 | 说明 |
| --- | --- |
| `case_id` | 样本唯一编号 |
| `anomaly_type` | `duplicate` / `split` / `fake_invoice` / `over_budget` / `cross_project` |
| `expected` | 只写本类检查名与期望状态 |
| `documents.claimIds` | 引用的报销单编号，第一项为主单 |
| `documents.invoiceNos` | 引用的发票编号，可省略 |
| `rationale` | 样本判定理由 |
| `budget` | 仅预算样本使用；省略表示缺预算，期望 `insufficient_evidence` |
| `organizationTaxId` | 仅发票样本使用；`null` 表示缺组织税号，期望 `insufficient_evidence` |

## 约定

- 期望状态只允许 `pass` / `fail` / `insufficient_evidence`。
- 负例覆盖“看起来像异常但实际合理”的情形，例如分期、正常分次、合理分摊。
- 单张主单且无关联单时，重复与拆单检查按证据不足处理。
- 指标只代表本合成集口径。禁止把本目录结果写成生产准确率或效果提升。

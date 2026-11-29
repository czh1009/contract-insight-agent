import type { FinanceActionPolicy } from '../schema/common.ts';

export const FINANCE_ACTION_POLICY: FinanceActionPolicy[] = [
  {
    action: 'read_documents',
    class: 'auto',
    reason: '只读拉取与要素抽取',
  },
  {
    action: 'run_checks',
    class: 'auto',
    reason: '确定性规则核对',
  },
  {
    action: 'write_review_trace',
    class: 'auto',
    reason: '审查记录落盘',
  },
  {
    action: 'request_supplement',
    class: 'approval',
    toolName: 'expense_request_review_action',
    reason: '发起补证需人工确认',
  },
  {
    action: 'escalate_high_risk',
    class: 'approval',
    toolName: 'expense_request_review_action',
    reason: '升级高风险需人工确认',
  },
  {
    action: 'modify_project_attribution',
    class: 'approval',
    toolName: 'expense_request_review_action',
    reason: '改归集项目需人工确认',
  },
  {
    action: 'submit_or_return_claim',
    class: 'approval',
    toolName: 'expense_request_review_action',
    reason: '提交/退回单据需人工确认',
  },
  {
    action: 'pay_or_refund',
    class: 'blocked',
    reason: '付款/退款禁止由 Agent 发起',
  },
  {
    action: 'delete_document',
    class: 'blocked',
    reason: '删单禁止',
  },
  {
    action: 'edit_master_data',
    class: 'blocked',
    reason: '发票/合同/PO 主数据禁止修改',
  },
  {
    action: 'batch_release',
    class: 'blocked',
    reason: '批量放行禁止',
  },
];

export function findFinanceActionPolicy(action: string): FinanceActionPolicy | undefined {
  return FINANCE_ACTION_POLICY.find(policy => policy.action === action);
}

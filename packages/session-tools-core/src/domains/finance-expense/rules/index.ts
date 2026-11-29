import type {
  CheckName,
  CheckResult,
  CheckStatus,
  EvidenceRef,
} from '../schema/common.ts';
import type { ExpenseClaim } from '../schema/claim.ts';
import type { Invoice } from '../schema/invoice.ts';
import type { Contract } from '../schema/contract.ts';
import type { PurchaseOrder } from '../schema/purchase-order.ts';
import type { TravelRecord } from '../schema/travel.ts';
import { checkAmountConsistency } from './amount.ts';
import { checkTimelineConsistency } from './timeline.ts';
import { checkPurchaseOrderMatch } from './po-match.ts';
import { checkApprovalChain, checkPersonOrgAttribution } from './person-org.ts';
import { checkDuplicateClaim } from './duplicate.ts';
import { checkSplitOrder } from './split-order.ts';
import { checkFakeInvoiceSignal } from './fake-invoice.ts';
import { checkBudgetOverrun } from './budget.ts';
import { checkCrossProject } from './cross-project.ts';

export interface ProjectMembership {
  projectId: string;
  employeeIds: string[];
  costCenterId: string;
}

export interface BudgetPlan {
  projectId: string;
  periodStart: string;
  periodEnd: string;
  limitMinor: number;
  currency: string;
}

export interface RuleInput {
  claim: ExpenseClaim;
  invoices: Invoice[];
  contract?: Contract;
  purchaseOrder?: PurchaseOrder;
  travel?: TravelRecord;
  projectMembership?: ProjectMembership;
  relatedClaims?: ExpenseClaim[];
  organizationTaxId?: string;
  budget?: BudgetPlan;
  amountToleranceMinor?: number;
  poExemptionAllowed?: boolean;
  approvalAmountThresholdMinor?: number;
  splitOrderSingleThresholdMinor?: number;
  splitOrderAggregateThresholdMinor?: number;
}

export const SUPPORTED_CHECK_NAMES = [
  'amount_consistency',
  'timeline_consistency',
  'po_match',
  'person_org_attribution',
  'approval_chain',
  'duplicate_claim',
  'split_order',
  'fake_invoice_signal',
  'budget_overrun',
  'cross_project',
] as const;

export type SupportedCheckName = (typeof SUPPORTED_CHECK_NAMES)[number];

export function buildPassResult(checkName: CheckName, reason: string): CheckResult {
  return { check: checkName, status: 'pass', reason, evidence: [] };
}

export function buildFailResult(
  checkName: CheckName,
  reason: string,
  evidence: EvidenceRef[],
  expected?: string,
  actual?: string,
): CheckResult {
  return { check: checkName, status: 'fail', expected, actual, reason, evidence };
}

export function buildInsufficientEvidenceResult(
  checkName: CheckName,
  reason: string,
  evidence: EvidenceRef[] = [],
): CheckResult {
  return { check: checkName, status: 'insufficient_evidence', reason, evidence };
}

export function buildClaimEvidence(claim: ExpenseClaim, field: string): EvidenceRef {
  return { artifact: 'claim', id: claim.claim_id, field, source_ref: claim.source_ref };
}

export function buildInvoiceEvidence(invoice: Invoice, field: string): EvidenceRef {
  return { artifact: 'invoice', id: invoice.invoice_no, field, source_ref: invoice.source_ref };
}

export function buildContractEvidence(contract: Contract, field: string): EvidenceRef {
  return { artifact: 'contract', id: contract.contract_id, field, source_ref: contract.source_ref };
}

export function buildPurchaseOrderEvidence(
  purchaseOrder: PurchaseOrder,
  field: string,
): EvidenceRef {
  return { artifact: 'po', id: purchaseOrder.po_id, field, source_ref: purchaseOrder.source_ref };
}

export function buildTravelEvidence(travel: TravelRecord, field: string): EvidenceRef {
  return { artifact: 'travel', id: travel.travel_id, field, source_ref: travel.source_ref };
}

export const RULE_FUNCTIONS: Record<
  SupportedCheckName,
  (ruleInput: RuleInput) => CheckResult
> = {
  amount_consistency: checkAmountConsistency,
  timeline_consistency: checkTimelineConsistency,
  po_match: checkPurchaseOrderMatch,
  person_org_attribution: checkPersonOrgAttribution,
  approval_chain: checkApprovalChain,
  duplicate_claim: checkDuplicateClaim,
  split_order: checkSplitOrder,
  fake_invoice_signal: checkFakeInvoiceSignal,
  budget_overrun: checkBudgetOverrun,
  cross_project: checkCrossProject,
};

export function aggregateCheckStatus(results: CheckResult[]): CheckStatus {
  if (results.some(result => result.status === 'fail')) {
    return 'fail';
  }
  if (results.some(result => result.status === 'insufficient_evidence')) {
    return 'insufficient_evidence';
  }
  return 'pass';
}

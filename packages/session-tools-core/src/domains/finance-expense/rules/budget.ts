import type { CheckResult } from '../schema/common.ts';
import {
  buildClaimEvidence,
  buildFailResult,
  buildInsufficientEvidenceResult,
  buildPassResult,
} from './index.ts';
import type { RuleInput } from './index.ts';

function isWithinPeriod(timestamp: string, periodStart: string, periodEnd: string): boolean {
  const recordTime = Date.parse(timestamp);
  return recordTime >= Date.parse(periodStart) && recordTime <= Date.parse(periodEnd);
}

export function checkBudgetOverrun(ruleInput: RuleInput): CheckResult {
  const { claim, budget, relatedClaims } = ruleInput;

  if (!budget) {
    return buildInsufficientEvidenceResult(
      'budget_overrun',
      'budget plan is missing',
      [buildClaimEvidence(claim, 'project_id')],
    );
  }

  if (budget.currency !== claim.amount.currency) {
    return buildInsufficientEvidenceResult(
      'budget_overrun',
      'budget currency differs from the claim currency',
      [buildClaimEvidence(claim, 'amount.currency')],
    );
  }

  if (
    claim.project_id !== budget.projectId ||
    !isWithinPeriod(claim.expense_date, budget.periodStart, budget.periodEnd)
  ) {
    return buildInsufficientEvidenceResult(
      'budget_overrun',
      'claim is outside the budget project or period',
      [buildClaimEvidence(claim, 'expense_date')],
    );
  }

  const scopedClaims = [claim, ...(relatedClaims ?? [])].filter(
    relatedClaim =>
      relatedClaim.claim_id === claim.claim_id ||
      (relatedClaim.project_id === budget.projectId &&
        isWithinPeriod(relatedClaim.expense_date, budget.periodStart, budget.periodEnd)),
  );

  const uniqueClaims = scopedClaims.filter(
    (scopedClaim, index) =>
      scopedClaims.findIndex(candidate => candidate.claim_id === scopedClaim.claim_id) === index,
  );

  const spendMinor = uniqueClaims.reduce(
    (totalMinor, scopedClaim) => totalMinor + scopedClaim.amount.amount_minor,
    0,
  );

  if (spendMinor > budget.limitMinor) {
    return buildFailResult(
      'budget_overrun',
      'budget period spend exceeds the budget limit',
      uniqueClaims.map(scopedClaim => buildClaimEvidence(scopedClaim, 'amount.amount_minor')),
      String(budget.limitMinor),
      String(spendMinor),
    );
  }

  return buildPassResult('budget_overrun', 'budget period spend stays within the budget limit');
}

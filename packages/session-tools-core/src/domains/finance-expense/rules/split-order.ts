import type { CheckResult } from '../schema/common.ts';
import {
  buildClaimEvidence,
  buildFailResult,
  buildInsufficientEvidenceResult,
  buildPassResult,
} from './index.ts';
import type { RuleInput } from './index.ts';

function readCalendarDate(timestamp: string): string {
  return timestamp.slice(0, 10);
}

export function checkSplitOrder(ruleInput: RuleInput): CheckResult {
  const { claim, relatedClaims } = ruleInput;

  if (relatedClaims === undefined) {
    return buildInsufficientEvidenceResult(
      'split_order',
      'related claims are missing',
      [buildClaimEvidence(claim, 'expense_date')],
    );
  }

  const singleThresholdMinor = ruleInput.splitOrderSingleThresholdMinor ?? 50000;
  const aggregateThresholdMinor = ruleInput.splitOrderAggregateThresholdMinor ?? 90000;
  const claimDate = readCalendarDate(claim.expense_date);

  const sameWindowClaims = relatedClaims.filter(relatedClaim => {
    if (relatedClaim.claim_id === claim.claim_id) {
      return false;
    }
    if (relatedClaim.employee_id !== claim.employee_id) {
      return false;
    }
    if (relatedClaim.project_id !== claim.project_id) {
      return false;
    }
    return readCalendarDate(relatedClaim.expense_date) === claimDate;
  });

  const groupedClaims = [claim, ...sameWindowClaims];

  if (groupedClaims.some(groupedClaim => groupedClaim.amount.currency !== claim.amount.currency)) {
    return buildInsufficientEvidenceResult(
      'split_order',
      'claim currencies differ inside the same expense window',
      groupedClaims.map(groupedClaim => buildClaimEvidence(groupedClaim, 'amount.currency')),
    );
  }

  const aggregateAmountMinor = groupedClaims.reduce(
    (totalMinor, groupedClaim) => totalMinor + groupedClaim.amount.amount_minor,
    0,
  );
  const everyClaimBelowSingleThreshold = groupedClaims.every(
    groupedClaim => groupedClaim.amount.amount_minor < singleThresholdMinor,
  );

  if (
    sameWindowClaims.length > 0 &&
    everyClaimBelowSingleThreshold &&
    aggregateAmountMinor >= aggregateThresholdMinor
  ) {
    return buildFailResult(
      'split_order',
      'same-day claims split one expense into amounts below the single-claim threshold',
      groupedClaims.map(groupedClaim => buildClaimEvidence(groupedClaim, 'amount.amount_minor')),
      String(aggregateThresholdMinor),
      String(aggregateAmountMinor),
    );
  }

  return buildPassResult(
    'split_order',
    'same-day claims do not exceed the split-order aggregate threshold',
  );
}

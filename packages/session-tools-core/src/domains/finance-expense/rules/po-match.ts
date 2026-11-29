import type { CheckResult } from '../schema/common.ts';
import {
  buildClaimEvidence,
  buildContractEvidence,
  buildFailResult,
  buildInsufficientEvidenceResult,
  buildPassResult,
  buildPurchaseOrderEvidence,
} from './index.ts';
import type { RuleInput } from './index.ts';

export function checkPurchaseOrderMatch(ruleInput: RuleInput): CheckResult {
  const { claim, purchaseOrder, contract } = ruleInput;
  const toleranceMinor = ruleInput.amountToleranceMinor ?? 0;

  if (!claim.po_id) {
    if (ruleInput.poExemptionAllowed) {
      return buildPassResult(
        'po_match',
        'claim has no purchase order and the policy allows exemption',
      );
    }
    return buildInsufficientEvidenceResult(
      'po_match',
      'claim has no purchase order and no exemption policy is available',
      [buildClaimEvidence(claim, 'po_id')],
    );
  }

  if (!purchaseOrder) {
    return buildInsufficientEvidenceResult(
      'po_match',
      `purchase order ${claim.po_id} is missing`,
      [buildClaimEvidence(claim, 'po_id')],
    );
  }

  if (purchaseOrder.project_id !== claim.project_id) {
    return buildFailResult(
      'po_match',
      'purchase order project differs from the claim project',
      [
        buildClaimEvidence(claim, 'project_id'),
        buildPurchaseOrderEvidence(purchaseOrder, 'project_id'),
      ],
      claim.project_id,
      purchaseOrder.project_id,
    );
  }

  if (purchaseOrder.amount.currency !== claim.amount.currency) {
    return buildFailResult(
      'po_match',
      'purchase order currency differs from the claim currency',
      [
        buildClaimEvidence(claim, 'amount.currency'),
        buildPurchaseOrderEvidence(purchaseOrder, 'amount.currency'),
      ],
      claim.amount.currency,
      purchaseOrder.amount.currency,
    );
  }

  if (
    Math.abs(claim.amount.amount_minor - purchaseOrder.amount.amount_minor) > toleranceMinor
  ) {
    return buildFailResult(
      'po_match',
      'claim amount differs from the purchase order amount',
      [
        buildClaimEvidence(claim, 'amount.amount_minor'),
        buildPurchaseOrderEvidence(purchaseOrder, 'amount.amount_minor'),
      ],
      String(claim.amount.amount_minor),
      String(purchaseOrder.amount.amount_minor),
    );
  }

  if (contract && contract.supplier_id !== purchaseOrder.supplier_id) {
    return buildFailResult(
      'po_match',
      'purchase order supplier differs from the contract supplier',
      [
        buildContractEvidence(contract, 'supplier_id'),
        buildPurchaseOrderEvidence(purchaseOrder, 'supplier_id'),
      ],
      contract.supplier_id,
      purchaseOrder.supplier_id,
    );
  }

  return buildPassResult(
    'po_match',
    'purchase order matches the claim on project, amount and supplier',
  );
}

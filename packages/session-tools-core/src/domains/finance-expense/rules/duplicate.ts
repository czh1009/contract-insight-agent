import type { CheckResult } from '../schema/common.ts';
import {
  buildClaimEvidence,
  buildFailResult,
  buildInsufficientEvidenceResult,
  buildPassResult,
} from './index.ts';
import type { RuleInput } from './index.ts';

export function checkDuplicateClaim(ruleInput: RuleInput): CheckResult {
  const { claim, relatedClaims } = ruleInput;

  if (relatedClaims === undefined) {
    return buildInsufficientEvidenceResult(
      'duplicate_claim',
      'related claims are missing',
      [buildClaimEvidence(claim, 'invoice_nos')],
    );
  }

  const duplicateClaims = relatedClaims.filter(relatedClaim => {
    if (relatedClaim.claim_id === claim.claim_id) {
      return false;
    }
    return relatedClaim.invoice_nos.some(invoiceNo => claim.invoice_nos.includes(invoiceNo));
  });

  if (duplicateClaims.length === 0) {
    return buildPassResult('duplicate_claim', 'no invoice number is reused by another claim');
  }

  const sharedInvoiceNos = new Set<string>();
  for (const duplicateClaim of duplicateClaims) {
    for (const invoiceNo of duplicateClaim.invoice_nos) {
      if (claim.invoice_nos.includes(invoiceNo)) {
        sharedInvoiceNos.add(invoiceNo);
      }
    }
  }

  return buildFailResult(
    'duplicate_claim',
    'an invoice number is reused by another claim',
    [
      buildClaimEvidence(claim, 'invoice_nos'),
      ...duplicateClaims.map(duplicateClaim => buildClaimEvidence(duplicateClaim, 'invoice_nos')),
    ],
    'unique invoice numbers',
    [...sharedInvoiceNos].join(','),
  );
}

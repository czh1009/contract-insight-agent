import type { CheckResult } from '../schema/common.ts';
import {
  buildClaimEvidence,
  buildFailResult,
  buildInsufficientEvidenceResult,
  buildInvoiceEvidence,
  buildPassResult,
} from './index.ts';
import type { RuleInput } from './index.ts';

export function checkFakeInvoiceSignal(ruleInput: RuleInput): CheckResult {
  const { claim, invoices, organizationTaxId } = ruleInput;

  if (!organizationTaxId) {
    return buildInsufficientEvidenceResult(
      'fake_invoice_signal',
      'organization tax id is missing',
      [buildClaimEvidence(claim, 'invoice_nos')],
    );
  }

  if (invoices.length === 0) {
    return buildInsufficientEvidenceResult(
      'fake_invoice_signal',
      'invoice documents are missing',
      [buildClaimEvidence(claim, 'invoice_nos')],
    );
  }

  const suspiciousInvoices = invoices.filter(
    invoice => invoice.buyer_tax_id !== organizationTaxId,
  );

  if (suspiciousInvoices.length === 0) {
    return buildPassResult(
      'fake_invoice_signal',
      'every invoice buyer tax id equals the organization tax id',
    );
  }

  return buildFailResult(
    'fake_invoice_signal',
    'an invoice buyer tax id differs from the organization tax id',
    [
      buildClaimEvidence(claim, 'invoice_nos'),
      ...suspiciousInvoices.map(invoice => buildInvoiceEvidence(invoice, 'buyer_tax_id')),
    ],
    organizationTaxId,
    suspiciousInvoices.map(invoice => invoice.buyer_tax_id).join(','),
  );
}

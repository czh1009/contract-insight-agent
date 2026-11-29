import type { CheckResult } from '../schema/common.ts';
import {
  buildClaimEvidence,
  buildFailResult,
  buildInsufficientEvidenceResult,
  buildInvoiceEvidence,
  buildPassResult,
  buildPurchaseOrderEvidence,
} from './index.ts';
import type { RuleInput } from './index.ts';

export function checkAmountConsistency(ruleInput: RuleInput): CheckResult {
  const { claim, invoices, purchaseOrder } = ruleInput;

  if (invoices.length === 0) {
    return buildInsufficientEvidenceResult(
      'amount_consistency',
      'invoice documents are missing',
      [buildClaimEvidence(claim, 'amount')],
    );
  }

  const toleranceMinor = ruleInput.amountToleranceMinor ?? 0;
  const currencyMismatchInvoices = invoices.filter(
    invoice => invoice.amount.currency !== claim.amount.currency,
  );

  if (currencyMismatchInvoices.length > 0) {
    return buildFailResult(
      'amount_consistency',
      'invoice currency differs from claim currency',
      [
        buildClaimEvidence(claim, 'amount.currency'),
        ...currencyMismatchInvoices.map(invoice => buildInvoiceEvidence(invoice, 'amount.currency')),
      ],
      claim.amount.currency,
      currencyMismatchInvoices.map(invoice => invoice.amount.currency).join(','),
    );
  }

  const taxBasisMismatchInvoices = invoices.filter(
    invoice => invoice.amount.tax_included !== claim.amount.tax_included,
  );

  if (taxBasisMismatchInvoices.length > 0) {
    return buildInsufficientEvidenceResult(
      'amount_consistency',
      'invoice tax basis differs from claim tax basis',
      [
        buildClaimEvidence(claim, 'amount.tax_included'),
        ...taxBasisMismatchInvoices.map(invoice => buildInvoiceEvidence(invoice, 'amount.tax_included')),
      ],
    );
  }

  const invoiceTotalMinor = invoices.reduce(
    (totalMinor, invoice) => totalMinor + invoice.amount.amount_minor,
    0,
  );

  if (Math.abs(claim.amount.amount_minor - invoiceTotalMinor) > toleranceMinor) {
    return buildFailResult(
      'amount_consistency',
      'claim amount differs from the invoice total',
      [
        buildClaimEvidence(claim, 'amount.amount_minor'),
        ...invoices.map(invoice => buildInvoiceEvidence(invoice, 'amount.amount_minor')),
      ],
      String(claim.amount.amount_minor),
      String(invoiceTotalMinor),
    );
  }

  if (purchaseOrder) {
    if (purchaseOrder.amount.currency !== claim.amount.currency) {
      return buildFailResult(
        'amount_consistency',
        'purchase order currency differs from claim currency',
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
        'amount_consistency',
        'claim amount differs from the purchase order amount',
        [
          buildClaimEvidence(claim, 'amount.amount_minor'),
          buildPurchaseOrderEvidence(purchaseOrder, 'amount.amount_minor'),
        ],
        String(claim.amount.amount_minor),
        String(purchaseOrder.amount.amount_minor),
      );
    }
  }

  return buildPassResult(
    'amount_consistency',
    purchaseOrder
      ? 'claim amount equals the invoice total and the purchase order amount'
      : 'claim amount equals the invoice total',
  );
}

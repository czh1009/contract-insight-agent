import type { CheckResult } from '../schema/common.ts';
import {
  buildClaimEvidence,
  buildContractEvidence,
  buildFailResult,
  buildInsufficientEvidenceResult,
  buildInvoiceEvidence,
  buildPassResult,
  buildTravelEvidence,
} from './index.ts';
import type { RuleInput } from './index.ts';

function readCalendarDate(timestamp: string): string {
  return timestamp.slice(0, 10);
}

export function checkTimelineConsistency(ruleInput: RuleInput): CheckResult {
  const { claim, invoices, contract, travel } = ruleInput;

  if (invoices.length === 0) {
    return buildInsufficientEvidenceResult(
      'timeline_consistency',
      'invoice documents are missing',
      [buildClaimEvidence(claim, 'expense_date')],
    );
  }

  const expenseDate = readCalendarDate(claim.expense_date);
  const submittedDate = readCalendarDate(claim.submitted_at);

  for (const invoice of invoices) {
    const issuedDate = readCalendarDate(invoice.issued_at);

    if (issuedDate < expenseDate) {
      return buildFailResult(
        'timeline_consistency',
        'invoice issue date is earlier than the expense date',
        [
          buildClaimEvidence(claim, 'expense_date'),
          buildInvoiceEvidence(invoice, 'issued_at'),
        ],
        expenseDate,
        issuedDate,
      );
    }

    if (issuedDate > submittedDate) {
      return buildFailResult(
        'timeline_consistency',
        'invoice issue date is later than the claim submission date',
        [
          buildClaimEvidence(claim, 'submitted_at'),
          buildInvoiceEvidence(invoice, 'issued_at'),
        ],
        submittedDate,
        issuedDate,
      );
    }
  }

  if (claim.contract_id && !contract) {
    return buildInsufficientEvidenceResult(
      'timeline_consistency',
      `contract ${claim.contract_id} is missing`,
      [buildClaimEvidence(claim, 'contract_id')],
    );
  }

  if (contract) {
    const effectiveFromDate = readCalendarDate(contract.effective_from);
    const effectiveToDate = readCalendarDate(contract.effective_to);

    if (expenseDate < effectiveFromDate || expenseDate > effectiveToDate) {
      return buildFailResult(
        'timeline_consistency',
        'expense date is outside the contract effective period',
        [
          buildClaimEvidence(claim, 'expense_date'),
          buildContractEvidence(contract, 'effective_from'),
          buildContractEvidence(contract, 'effective_to'),
        ],
        `${effectiveFromDate}..${effectiveToDate}`,
        expenseDate,
      );
    }
  }

  if (claim.travel_id && !travel) {
    return buildInsufficientEvidenceResult(
      'timeline_consistency',
      `travel record ${claim.travel_id} is missing`,
      [buildClaimEvidence(claim, 'travel_id')],
    );
  }

  if (travel) {
    const departedDate = readCalendarDate(travel.departed_at);
    const returnedDate = readCalendarDate(travel.returned_at);

    if (expenseDate < departedDate || expenseDate > returnedDate) {
      return buildFailResult(
        'timeline_consistency',
        'expense date is outside the travel period',
        [
          buildClaimEvidence(claim, 'expense_date'),
          buildTravelEvidence(travel, 'departed_at'),
          buildTravelEvidence(travel, 'returned_at'),
        ],
        `${departedDate}..${returnedDate}`,
        expenseDate,
      );
    }
  }

  return buildPassResult(
    'timeline_consistency',
    'expense, invoice, submission, contract and travel dates are consistent',
  );
}

import { describe, expect, it } from 'bun:test';
import type {
  CheckResult,
  CheckStatus,
  EvidenceRef,
  SourceRef,
} from '../schema/common.ts';
import type { ReviewTrace } from '../review/trace.ts';
import { reviewTrace } from '../review/reviewer.ts';

const claimSourceRef: SourceRef = {
  source_id: 'fixture:claim:CLM-0001',
  source_system: 'claim',
  retrieved_at: '2026-11-29T00:00:00.000Z',
  source_timestamp: '2026-03-10T09:30:00+08:00',
  identity_key: 'CLM-0001',
  retrieval_status: 'ok',
};

const invoiceSourceRef: SourceRef = {
  source_id: 'fixture:invoice:INV-0001',
  source_system: 'invoice',
  retrieved_at: '2026-11-29T00:00:00.000Z',
  source_timestamp: '2026-03-05T16:00:00+08:00',
  identity_key: 'INV-0001',
  retrieval_status: 'ok',
};

const claimEvidence: EvidenceRef = {
  artifact: 'claim',
  id: 'CLM-0001',
  field: 'amount',
  source_ref: claimSourceRef,
};

const invoiceEvidence: EvidenceRef = {
  artifact: 'invoice',
  id: 'INV-0001',
  field: 'amount',
  source_ref: invoiceSourceRef,
};

function buildPassCheck(checkName: CheckResult['check']): CheckResult {
  return { check: checkName, status: 'pass', reason: 'values are consistent', evidence: [] };
}

function buildFailCheck(
  checkName: CheckResult['check'],
  evidence: EvidenceRef[],
): CheckResult {
  return {
    check: checkName,
    status: 'fail',
    expected: '88000',
    actual: '128000',
    reason: 'claim amount differs from the invoice total',
    evidence,
  };
}

function buildTrace(checks: CheckResult[], overall: CheckStatus): ReviewTrace {
  return {
    review_id: 'CLM-0001-20261129T000000',
    claim_id: 'CLM-0001',
    started_at: '2026-11-29T00:00:00.000Z',
    input_snapshot: {
      claim: {
        claim_id: 'CLM-0001',
        employee_id: 'EMP-1001',
        project_id: 'PRJ-ALPHA',
        cost_center: 'CC-RD-01',
        amount: { amount_minor: 128000, currency: 'CNY', tax_included: true },
        submitted_at: '2026-03-10T09:30:00+08:00',
        expense_date: '2026-03-05T14:00:00+08:00',
        invoice_nos: ['INV-0001'],
        approval_chain: [],
        source_ref: claimSourceRef,
      },
      invoices: [],
    },
    tool_calls: [],
    checks,
    conclusion: {
      overall,
      anomaly_candidates: [],
      supplement_suggestions: [],
    },
    approval_requests: [],
    decisions: [],
  };
}

describe('read only reviewer', () => {
  it('asks for more evidence when a fail has single-sided evidence', () => {
    const trace = buildTrace([buildFailCheck('amount_consistency', [claimEvidence])], 'fail');

    const reviewerOutput = reviewTrace({ trace });

    expect(reviewerOutput.verdict).toBe('need_more_evidence');
    expect(reviewerOutput.asymmetric_evidence).toBe(true);
  });

  it('approves when all checks pass with complete evidence', () => {
    const trace = buildTrace(
      [buildPassCheck('amount_consistency'), buildPassCheck('timeline_consistency')],
      'pass',
    );

    const reviewerOutput = reviewTrace({ trace });

    expect(reviewerOutput.verdict).toBe('approve');
    expect(reviewerOutput.asymmetric_evidence).toBe(false);
  });

  it('rejects when the conclusion contradicts the check aggregate', () => {
    const trace = buildTrace(
      [buildFailCheck('amount_consistency', [claimEvidence, invoiceEvidence])],
      'pass',
    );

    const reviewerOutput = reviewTrace({ trace });

    expect(reviewerOutput.verdict).toBe('reject');
  });

  it('rejects a fail result with equal expected and actual values', () => {
    const contradictoryCheck: CheckResult = {
      check: 'amount_consistency',
      status: 'fail',
      expected: '128000',
      actual: '128000',
      reason: 'claim amount differs from the invoice total',
      evidence: [claimEvidence, invoiceEvidence],
    };
    const trace = buildTrace([contradictoryCheck], 'fail');

    const reviewerOutput = reviewTrace({ trace });

    expect(reviewerOutput.verdict).toBe('reject');
  });

  it('asks for more evidence when a fail has no evidence', () => {
    const trace = buildTrace([buildFailCheck('amount_consistency', [])], 'fail');

    const reviewerOutput = reviewTrace({ trace });

    expect(reviewerOutput.verdict).toBe('need_more_evidence');
    expect(reviewerOutput.asymmetric_evidence).toBe(false);
  });
});

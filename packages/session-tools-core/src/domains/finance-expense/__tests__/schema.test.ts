import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SourceRef } from '../schema/common.ts';
import {
  CheckResultSchema,
  ContractSchema,
  ExpenseClaimSchema,
  InvoiceSchema,
  PolicyClauseSchema,
  PurchaseOrderSchema,
  TravelRecordSchema,
} from '../schema/index.ts';
import { ReviewTraceSchema } from '../review/trace.ts';

const fixtureRetrievedAt = '2026-03-10T10:00:00+08:00';

function buildSourceRef(
  sourceSystem: SourceRef['source_system'],
  sourceId: string,
  identityKey: string,
): SourceRef {
  return {
    source_id: sourceId,
    source_system: sourceSystem,
    retrieved_at: fixtureRetrievedAt,
    source_timestamp: '2026-03-09T18:00:00+08:00',
    identity_key: identityKey,
    retrieval_status: 'ok',
  };
}

function buildValidClaim() {
  return {
    claim_id: 'CLM-0001',
    employee_id: 'EMP-1001',
    project_id: 'PRJ-ALPHA',
    cost_center: 'CC-RD-01',
    amount: {
      amount_minor: 128000,
      currency: 'CNY',
      tax_included: true,
      tax_amount_minor: 7253,
    },
    submitted_at: '2026-03-10T09:30:00+08:00',
    expense_date: '2026-03-05T14:00:00+08:00',
    invoice_nos: ['INV-0001', 'INV-0002'],
    contract_id: 'CT-0001',
    po_id: 'PO-0001',
    approval_chain: [
      {
        level: 1,
        approver_id: 'EMP-2001',
        approved_at: '2026-03-10T15:00:00+08:00',
      },
    ],
    source_ref: buildSourceRef('claim', 'SRC-CLM-0001', 'CLM-0001'),
  };
}

function buildValidInvoice() {
  return {
    invoice_no: 'INV-0001',
    issuer_tax_id: 'TAX-SUP-001',
    buyer_tax_id: 'TAX-BUY-001',
    amount: {
      amount_minor: 88000,
      currency: 'CNY',
      tax_included: true,
      tax_amount_minor: 4981,
    },
    issued_at: '2026-03-05T16:00:00+08:00',
    item_summary: '差旅住宿费',
    source_ref: buildSourceRef('invoice', 'SRC-INV-0001', 'INV-0001'),
  };
}

function buildValidContract() {
  return {
    contract_id: 'CT-0001',
    supplier_id: 'SUP-001',
    project_id: 'PRJ-ALPHA',
    amount: {
      amount_minor: 3000000,
      currency: 'CNY',
      tax_included: true,
    },
    effective_from: '2026-01-01T00:00:00+08:00',
    effective_to: '2026-12-31T23:59:59+08:00',
    source_ref: buildSourceRef('contract', 'SRC-CT-0001', 'CT-0001'),
  };
}

function buildValidPurchaseOrder() {
  return {
    po_id: 'PO-0001',
    supplier_id: 'SUP-001',
    project_id: 'PRJ-ALPHA',
    amount: {
      amount_minor: 128000,
      currency: 'CNY',
      tax_included: true,
    },
    ordered_at: '2026-03-01T10:00:00+08:00',
    source_ref: buildSourceRef('po', 'SRC-PO-0001', 'PO-0001'),
  };
}

function buildValidTravel() {
  return {
    travel_id: 'TR-0001',
    employee_id: 'EMP-1001',
    project_id: 'PRJ-ALPHA',
    destination: '上海',
    departed_at: '2026-03-17T08:00:00+08:00',
    returned_at: '2026-03-20T20:00:00+08:00',
    amount: {
      amount_minor: 320000,
      currency: 'CNY',
      tax_included: true,
    },
    source_ref: buildSourceRef('travel', 'SRC-TR-0001', 'TR-0001'),
  };
}

function buildValidPolicyClause() {
  return {
    clause_id: 'POL-TRAVEL-001',
    version: '2026.1',
    title: '差旅住宿标准',
    clause_text: '一线城市住宿标准为每晚八百元。',
    effective_from: '2026-01-01T00:00:00+08:00',
    effective_to: '2026-12-31T23:59:59+08:00',
    source_ref: buildSourceRef('erp', 'SRC-POL-001', 'POL-TRAVEL-001'),
  };
}

function buildValidTrace() {
  return {
    review_id: 'CLM-0001-20260310T100000',
    claim_id: 'CLM-0001',
    started_at: fixtureRetrievedAt,
    finished_at: '2026-03-10T10:02:00+08:00',
    input_snapshot: {
      claim: buildValidClaim(),
      invoices: [buildValidInvoice()],
    },
    tool_calls: [
      {
        name: 'expense_query_claim',
        at: fixtureRetrievedAt,
        args_digest: 'sha256:9f2c',
        result_status: 'ok',
      },
    ],
    checks: [],
    conclusion: {
      overall: 'pass',
      anomaly_candidates: [],
      supplement_suggestions: [],
    },
    approval_requests: [
      {
        request_id: 'REQ-0001',
        action: 'request_supplement',
        status: 'pending',
        payload: { claim_id: 'CLM-0001' },
        requested_at: fixtureRetrievedAt,
      },
    ],
    decisions: [],
  };
}

describe('ExpenseClaimSchema', () => {
  it('accepts a complete claim', () => {
    expect(ExpenseClaimSchema.safeParse(buildValidClaim()).success).toBe(true);
  });

  it('rejects a claim without source_ref', () => {
    const claimWithoutSourceRef: Record<string, unknown> = { ...buildValidClaim() };
    delete claimWithoutSourceRef.source_ref;
    expect(ExpenseClaimSchema.safeParse(claimWithoutSourceRef).success).toBe(false);
  });

  it('rejects a fractional amount_minor', () => {
    const claimWithFractionalAmount = buildValidClaim();
    claimWithFractionalAmount.amount.amount_minor = 128000.5;
    expect(ExpenseClaimSchema.safeParse(claimWithFractionalAmount).success).toBe(false);
  });

  it('rejects a currency code outside ISO4217 uppercase form', () => {
    const claimWithInvalidCurrency = buildValidClaim();
    claimWithInvalidCurrency.amount.currency = 'cny';
    expect(ExpenseClaimSchema.safeParse(claimWithInvalidCurrency).success).toBe(false);
  });

  it('rejects a timestamp without ISO8601 offset', () => {
    const claimWithInvalidTimestamp = buildValidClaim();
    claimWithInvalidTimestamp.submitted_at = '2026/03/10 09:30';
    expect(ExpenseClaimSchema.safeParse(claimWithInvalidTimestamp).success).toBe(false);
  });
});

describe('document schemas', () => {
  it('accepts a valid invoice', () => {
    expect(InvoiceSchema.safeParse(buildValidInvoice()).success).toBe(true);
  });

  it('accepts a valid contract', () => {
    expect(ContractSchema.safeParse(buildValidContract()).success).toBe(true);
  });

  it('accepts a valid purchase order', () => {
    expect(PurchaseOrderSchema.safeParse(buildValidPurchaseOrder()).success).toBe(true);
  });

  it('accepts a valid travel record', () => {
    expect(TravelRecordSchema.safeParse(buildValidTravel()).success).toBe(true);
  });

  it('accepts a valid policy clause', () => {
    expect(PolicyClauseSchema.safeParse(buildValidPolicyClause()).success).toBe(true);
  });

  it('rejects a document without source_ref', () => {
    const invoiceWithoutSourceRef: Record<string, unknown> = { ...buildValidInvoice() };
    delete invoiceWithoutSourceRef.source_ref;
    expect(InvoiceSchema.safeParse(invoiceWithoutSourceRef).success).toBe(false);
  });
});

describe('CheckResultSchema', () => {
  it('rejects a fail result without evidence', () => {
    const failingCheckWithoutEvidence = {
      check: 'amount_consistency',
      status: 'fail',
      reason: 'claim amount differs from invoice total',
      evidence: [],
    };
    expect(CheckResultSchema.safeParse(failingCheckWithoutEvidence).success).toBe(false);
  });

  it('accepts a fail result with evidence', () => {
    const failingCheckWithEvidence = {
      check: 'amount_consistency',
      status: 'fail',
      expected: '88000',
      actual: '128000',
      reason: 'claim amount differs from invoice total',
      evidence: [
        {
          artifact: 'invoice',
          id: 'INV-0001',
          field: 'amount',
          source_ref: buildSourceRef('invoice', 'SRC-INV-0001', 'INV-0001'),
        },
      ],
    };
    expect(CheckResultSchema.safeParse(failingCheckWithEvidence).success).toBe(true);
  });

  it('accepts an insufficient_evidence result without evidence', () => {
    const insufficientCheck = {
      check: 'po_match',
      status: 'insufficient_evidence',
      reason: 'purchase order is missing',
      evidence: [],
    };
    expect(CheckResultSchema.safeParse(insufficientCheck).success).toBe(true);
  });
});

describe('ReviewTraceSchema', () => {
  it('accepts a trace with a pending approval request and no decision', () => {
    expect(ReviewTraceSchema.safeParse(buildValidTrace()).success).toBe(true);
  });

  it('rejects an approval request outside pending status', () => {
    const pendingRequest = buildValidTrace().approval_requests[0];
    const traceWithApprovedRequest = {
      ...buildValidTrace(),
      approval_requests: [{ ...pendingRequest, status: 'approved' }],
    };
    expect(ReviewTraceSchema.safeParse(traceWithApprovedRequest).success).toBe(false);
  });
});

describe('fixtures', () => {
  const fixtureFileNames = ['claims.json', 'invoices.json', 'contracts.json', 'pos.json', 'travels.json'];

  for (const fixtureFileName of fixtureFileNames) {
    it(`loads ${fixtureFileName} as a non-empty array`, () => {
      const fixtureFilePath = join(import.meta.dir, '..', 'fixtures', fixtureFileName);
      const fixtureRecords: unknown = JSON.parse(readFileSync(fixtureFilePath, 'utf8'));
      expect(Array.isArray(fixtureRecords)).toBe(true);
      expect((fixtureRecords as unknown[]).length).toBeGreaterThan(0);
    });
  }
});

import { describe, expect, it } from 'bun:test'
import {
  findFinanceApprovals,
  parseFinanceApprovalCommand,
  parseFinanceApprovalResult,
} from './finance-approval'

describe('parseFinanceApprovalCommand', () => {
  it('parses a finance review action payload', () => {
    const preview = parseFinanceApprovalCommand(
      'mcp__session__expense_request_review_action',
      JSON.stringify({
        claimId: 'CLM-0001',
        action: 'request_supplement',
        anomalyType: 'duplicate',
        evidenceRefs: ['claim:CLM-0001', 'invoice:INV-0001'],
        suggestedAction: 'collect the missing invoice copy',
        impactAmount: { amount_minor: 128000, currency: 'CNY' },
        impactProject: 'PRJ-ALPHA',
        note: 'second review',
      }),
    )

    expect(preview?.claimId).toBe('CLM-0001')
    expect(preview?.action).toBe('request_supplement')
    expect(preview?.anomalyType).toBe('duplicate')
    expect(preview?.evidenceCount).toBe(2)
    expect(preview?.impactAmount).toBe('128000 CNY')
    expect(preview?.impactProject).toBe('PRJ-ALPHA')
    expect(preview?.note).toBe('second review')
  })

  it('returns null for other tools', () => {
    expect(parseFinanceApprovalCommand('mcp__session__expense_query_claim', '{}')).toBeNull()
  })

  it('returns null for malformed commands', () => {
    expect(
      parseFinanceApprovalCommand('mcp__session__expense_request_review_action', 'not-json'),
    ).toBeNull()
  })
})

describe('parseFinanceApprovalResult', () => {
  it('parses request and review ids from the tool result', () => {
    const result = parseFinanceApprovalResult(
      'mcp__session__expense_request_review_action',
      'Recorded approval request request_id=REQ-CLM-0001-20261129T100000 review_id=CLM-0001-20261129T100000 with status pending.',
    )

    expect(result).toEqual({
      requestId: 'REQ-CLM-0001-20261129T100000',
      reviewId: 'CLM-0001-20261129T100000',
    })
  })

  it('returns null for other tools or missing request ids', () => {
    expect(
      parseFinanceApprovalResult('mcp__session__expense_query_claim', 'request_id=REQ-1'),
    ).toBeNull()
    expect(
      parseFinanceApprovalResult('mcp__session__expense_request_review_action', 'no ids here'),
    ).toBeNull()
  })
})

describe('findFinanceApprovals', () => {
  it('finds each completed approval activity once', () => {
    const approvals = findFinanceApprovals([
      {
        status: 'completed',
        toolName: 'mcp__session__expense_request_review_action',
        content: 'request_id=REQ-1 review_id=REV-1',
        toolInput: { claimId: 'CLM-0001' },
      },
      {
        status: 'completed',
        toolName: 'mcp__session__expense_request_review_action',
        content: 'request_id=REQ-2 review_id=REV-2',
        toolInput: { claimId: 'CLM-0002' },
      },
      {
        status: 'completed',
        toolName: 'mcp__session__expense_request_review_action',
        content: 'request_id=REQ-1 review_id=REV-1',
        toolInput: { claimId: 'CLM-0001' },
      },
    ])

    expect(approvals).toEqual([
      { requestId: 'REQ-1', reviewId: 'REV-1', claimId: 'CLM-0001' },
      { requestId: 'REQ-2', reviewId: 'REV-2', claimId: 'CLM-0002' },
    ])
  })

  it('ignores failed or incomplete activities', () => {
    const approvals = findFinanceApprovals([
      {
        status: 'error',
        toolName: 'mcp__session__expense_request_review_action',
        content: 'request_id=REQ-1 review_id=REV-1',
        toolInput: { claimId: 'CLM-0001' },
      },
      {
        status: 'running',
        toolName: 'mcp__session__expense_request_review_action',
        content: 'request_id=REQ-2 review_id=REV-2',
        toolInput: { claimId: 'CLM-0001' },
      },
    ])

    expect(approvals).toEqual([])
  })
})

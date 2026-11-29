import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  handleExpenseCheckClaim,
  handleExpenseRequestReviewAction,
} from '@craft-agent/session-tools-core'
import type { ToolResult } from '@craft-agent/session-tools-core'
import { buildFinanceToolContext, recordFinanceDecision } from './finance'

let workspacePath = ''

function buildContext() {
  return buildFinanceToolContext(workspacePath)
}

function readStructuredResult(toolResult: ToolResult): Record<string, unknown> {
  return toolResult.structuredContent as Record<string, unknown>
}

async function createPendingApprovalRequest() {
  const checkResult = await handleExpenseCheckClaim(buildContext(), { claimId: 'CLM-0001' })
  const reviewId = readStructuredResult(checkResult).review_id as string
  const actionResult = await handleExpenseRequestReviewAction(buildContext(), {
    claimId: 'CLM-0001',
    action: 'request_supplement',
    anomalyType: 'duplicate',
    evidenceRefs: ['claim:CLM-0001'],
    suggestedAction: 'collect the missing invoice copy',
    impactAmount: { amount_minor: 128000, currency: 'CNY' },
    impactProject: 'PRJ-ALPHA',
  })
  const requestId = readStructuredResult(actionResult).request_id as string
  return { reviewId, requestId }
}

function readTraceFile(reviewId: string) {
  const traceFilePath = join(workspacePath, 'data', 'reviews', `${reviewId}.json`)
  return JSON.parse(readFileSync(traceFilePath, 'utf8'))
}

beforeEach(() => {
  workspacePath = mkdtempSync(join(tmpdir(), 'finance-rpc-decision-'))
})

afterEach(() => {
  rmSync(workspacePath, { recursive: true, force: true })
})

describe('recordFinanceDecision', () => {
  it('records an approved decision and keeps the request pending', async () => {
    const { reviewId, requestId } = await createPendingApprovalRequest()

    const structuredResult = await recordFinanceDecision(workspacePath, {
      claimId: 'CLM-0001',
      requestId,
      decision: 'approved',
      decidedBy: 'reviewer-1',
      decidedAt: '2026-11-29T10:00:00.000Z',
    })

    const parsedTrace = readTraceFile(reviewId)

    expect(structuredResult?.status).toBe('recorded')
    expect(parsedTrace.decisions).toHaveLength(1)
    expect(parsedTrace.decisions[0].decision).toBe('approved')
    expect(parsedTrace.approval_requests[0].status).toBe('pending')
  })

  it('rejects a duplicate decision', async () => {
    const { requestId } = await createPendingApprovalRequest()

    await recordFinanceDecision(workspacePath, {
      claimId: 'CLM-0001',
      requestId,
      decision: 'approved',
      decidedBy: 'reviewer-1',
      decidedAt: '2026-11-29T10:00:00.000Z',
    })

    expect(
      recordFinanceDecision(workspacePath, {
        claimId: 'CLM-0001',
        requestId,
        decision: 'denied',
        decidedBy: 'reviewer-2',
        decidedAt: '2026-11-29T11:00:00.000Z',
      }),
    ).rejects.toThrow('INVALID_ARGUMENT')
  })

  it('rejects an unknown request id', async () => {
    await createPendingApprovalRequest()

    expect(
      recordFinanceDecision(workspacePath, {
        claimId: 'CLM-0001',
        requestId: 'REQ-UNKNOWN',
        decision: 'approved',
        decidedBy: 'reviewer-1',
        decidedAt: '2026-11-29T10:00:00.000Z',
      }),
    ).rejects.toThrow('NOT_FOUND')
  })
})

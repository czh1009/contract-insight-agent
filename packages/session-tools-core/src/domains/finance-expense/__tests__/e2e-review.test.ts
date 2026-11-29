import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SessionToolContext } from '../../../context.ts';
import type { ToolResult } from '../../../types.ts';
import { handleExpenseQueryClaim } from '../../../handlers/finance/query-claim.ts';
import { handleExpenseCheckClaim } from '../../../handlers/finance/check-claim.ts';
import { handleExpenseRequestReviewAction } from '../../../handlers/finance/review-action.ts';
import { handleExpenseRecordReviewDecision } from '../../../handlers/finance/record-review-decision.ts';
import { handleExpenseReviewTrace } from '../../../handlers/finance/review-trace.ts';
import { handleExpenseGetReviewTrace } from '../../../handlers/finance/get-review-trace.ts';

let workspacePath = '';

function buildContext(): SessionToolContext {
  return {
    workspacePath,
    fs: {
      exists: (filePath: string) => existsSync(filePath),
      readFile: (filePath: string) => readFileSync(filePath, 'utf8'),
      readFileBuffer: (filePath: string) => readFileSync(filePath),
      writeFile: (filePath: string, content: string) => writeFileSync(filePath, content),
      isDirectory: (filePath: string) => statSync(filePath).isDirectory(),
      readdir: (filePath: string) => readdirSync(filePath),
      stat: (filePath: string) => statSync(filePath),
    },
  } as unknown as SessionToolContext;
}

function readStructuredResult(toolResult: ToolResult): Record<string, unknown> {
  return toolResult.structuredContent as Record<string, unknown>;
}

beforeEach(() => {
  workspacePath = mkdtempSync(join(tmpdir(), 'finance-e2e-'));
});

afterEach(() => {
  rmSync(workspacePath, { recursive: true, force: true });
});

describe('end-to-end expense review', () => {
  it('runs query, check, approval request, human decision, reviewer and trace read', async () => {
    const context = buildContext();

    const queryResult = await handleExpenseQueryClaim(context, { claimId: 'CLM-0001' });
    expect(queryResult.isError).toBe(false);

    const checkResult = await handleExpenseCheckClaim(context, { claimId: 'CLM-0001' });
    expect(checkResult.isError).toBe(false);
    const reviewId = readStructuredResult(checkResult).review_id as string;

    const actionResult = await handleExpenseRequestReviewAction(context, {
      claimId: 'CLM-0001',
      action: 'request_supplement',
      anomalyType: 'duplicate',
      evidenceRefs: ['claim:CLM-0001'],
      suggestedAction: 'collect the missing invoice copy',
      impactAmount: { amount_minor: 128000, currency: 'CNY' },
      impactProject: 'PRJ-ALPHA',
    });
    expect(actionResult.isError).toBe(false);
    const requestId = readStructuredResult(actionResult).request_id as string;

    const decisionResult = await handleExpenseRecordReviewDecision(context, {
      claimId: 'CLM-0001',
      requestId,
      decision: 'approved',
      decidedBy: 'reviewer-1',
      decidedAt: '2026-11-29T10:00:00.000Z',
    });
    expect(decisionResult.isError).toBe(false);

    const reviewerResult = await handleExpenseReviewTrace(context, { reviewId });
    expect(reviewerResult.isError).toBe(false);
    const reviewerVerdict = (readStructuredResult(reviewerResult).reviewer as Record<string, unknown>)
      .verdict;
    expect(['approve', 'reject', 'need_more_evidence']).toContain(reviewerVerdict as string);

    const traceReadResult = await handleExpenseGetReviewTrace(context, { reviewId });
    const traceRead = readStructuredResult(traceReadResult);

    expect(traceReadResult.isError).toBe(false);
    expect((traceRead.decisions as unknown[]).length).toBe(1);
    expect((traceRead.approval_requests as Array<Record<string, unknown>>)[0].status).toBe(
      'pending',
    );
    expect((traceRead.reviewer as Record<string, unknown>).verdict).toBe(reviewerVerdict);
  });
});

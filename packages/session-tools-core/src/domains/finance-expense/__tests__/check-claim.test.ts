import { afterAll, describe, expect, it } from 'bun:test';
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
import { handleExpenseCheckClaim } from '../../../handlers/finance/check-claim.ts';

const workspacePath = mkdtempSync(join(tmpdir(), 'finance-check-claim-'));

const fakeContext = {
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

afterAll(() => {
  rmSync(workspacePath, { recursive: true, force: true });
});

interface CheckClaimStructuredResult {
  claimId: string;
  results: Array<{ check: string; status: string; evidence: unknown[] }>;
  overall: string;
  generated_at: string;
  review_id: string;
  trace_status: string;
}

function readStructuredResult(toolResult: ToolResult): CheckClaimStructuredResult {
  return toolResult.structuredContent as unknown as CheckClaimStructuredResult;
}

describe('handleExpenseCheckClaim', () => {
  it('runs all supported checks for a known claim', async () => {
    const toolResult = await handleExpenseCheckClaim(fakeContext, { claimId: 'CLM-0001' });
    const structuredResult = readStructuredResult(toolResult);

    expect(toolResult.isError).toBe(false);
    expect(structuredResult.results).toHaveLength(10);
    expect(structuredResult.overall).toBe('insufficient_evidence');
    expect(structuredResult.trace_status).toBe('written');
    expect(structuredResult.review_id.length).toBeGreaterThan(0);
    expect(structuredResult.results.some(result => result.status === 'fail')).toBe(false);
  });

  it('runs only the requested check', async () => {
    const toolResult = await handleExpenseCheckClaim(fakeContext, {
      claimId: 'CLM-0001',
      checks: ['amount_consistency'],
    });
    const structuredResult = readStructuredResult(toolResult);

    expect(structuredResult.results).toHaveLength(1);
    expect(structuredResult.results[0].check).toBe('amount_consistency');
    expect(structuredResult.overall).toBe('pass');
  });

  it('returns NOT_FOUND for an unknown claim id', async () => {
    const toolResult = await handleExpenseCheckClaim(fakeContext, { claimId: 'CLM-9999' });

    expect(toolResult.isError).toBe(true);
    expect(toolResult.content[0].text.startsWith('[ERROR] NOT_FOUND')).toBe(true);
  });

  it('returns INVALID_ARGUMENT for an unsupported check name', async () => {
    const toolResult = await handleExpenseCheckClaim(fakeContext, {
      claimId: 'CLM-0001',
      checks: ['unknown_check'],
    });

    expect(toolResult.isError).toBe(true);
    expect(toolResult.content[0].text.startsWith('[ERROR] INVALID_ARGUMENT')).toBe(true);
  });
});

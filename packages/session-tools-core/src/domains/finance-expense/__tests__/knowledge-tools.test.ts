import { describe, expect, it } from 'bun:test';
import type { SessionToolContext } from '../../../context.ts';
import type { ToolResult } from '../../../types.ts';
import { SESSION_TOOL_DEFS } from '../../../tool-defs.ts';
import { handleExpenseLookupPolicy } from '../../../handlers/finance/lookup-policy.ts';
import { handleExpenseFindSimilarCases } from '../../../handlers/finance/find-similar-cases.ts';

const unusedContext = {} as unknown as SessionToolContext;

function readStructuredResult(toolResult: ToolResult): Record<string, unknown> {
  return toolResult.structuredContent as Record<string, unknown>;
}

describe('expense_lookup_policy', () => {
  it('returns policy hits with clause id and version', async () => {
    const toolResult = await handleExpenseLookupPolicy(unusedContext, { query: '发票 税号' });
    const structuredResult = readStructuredResult(toolResult);
    const items = structuredResult.items as Array<Record<string, unknown>>;

    expect(toolResult.isError).toBe(false);
    expect(structuredResult.dataset).toBe('synthetic');
    expect(items.length).toBeGreaterThan(0);
    expect(items[0].clause_id).toBe('POL-INVOICE-001');
    expect(items[0].version).toBe('2026.1');
  });

  it('honours the limit argument', async () => {
    const toolResult = await handleExpenseLookupPolicy(unusedContext, {
      query: '住宿',
      limit: 1,
    });
    const structuredResult = readStructuredResult(toolResult);
    const items = structuredResult.items as Array<Record<string, unknown>>;

    expect(items).toHaveLength(1);
    expect(structuredResult.total).toBeGreaterThanOrEqual(1);
  });

  it('rejects an empty query', async () => {
    const toolResult = await handleExpenseLookupPolicy(unusedContext, { query: '   ' });

    expect(toolResult.isError).toBe(true);
    expect(toolResult.content[0].text).toContain('INVALID_ARGUMENT');
  });
});

describe('expense_find_similar_cases', () => {
  it('ranks duplicate cases by matching document keys', async () => {
    const toolResult = await handleExpenseFindSimilarCases(unusedContext, {
      anomalyType: 'duplicate',
      documentKeys: { claim_id: 'CLM-0002', invoice_no: 'INV-0003' },
    });
    const structuredResult = readStructuredResult(toolResult);
    const items = structuredResult.items as Array<Record<string, unknown>>;

    expect(toolResult.isError).toBe(false);
    expect(structuredResult.dataset).toBe('synthetic');
    expect(items.length).toBeGreaterThanOrEqual(2);
    expect(items[0].case_id).toBe('CASE-2026-009');
    expect(items[1].case_id).toBe('CASE-2026-001');
    expect(items[0].human_conclusion).toBe('confirmed');
  });

  it('rejects an unsupported anomaly type', async () => {
    const toolResult = await handleExpenseFindSimilarCases(unusedContext, {
      anomalyType: 'unknown' as never,
      documentKeys: { claim_id: 'CLM-0002' },
    });

    expect(toolResult.isError).toBe(true);
    expect(toolResult.content[0].text).toContain('INVALID_ARGUMENT');
  });

  it('rejects empty document keys', async () => {
    const toolResult = await handleExpenseFindSimilarCases(unusedContext, {
      anomalyType: 'duplicate',
      documentKeys: {},
    });

    expect(toolResult.isError).toBe(true);
    expect(toolResult.content[0].text).toContain('INVALID_ARGUMENT');
  });
});

describe('knowledge tool registration', () => {
  it('registers both knowledge tools as read-only', () => {
    const policyTool = SESSION_TOOL_DEFS.find(def => def.name === 'expense_lookup_policy');
    const caseTool = SESSION_TOOL_DEFS.find(def => def.name === 'expense_find_similar_cases');

    expect(policyTool?.safeMode).toBe('allow');
    expect(policyTool?.readOnly).toBe(true);
    expect(caseTool?.safeMode).toBe('allow');
    expect(caseTool?.readOnly).toBe(true);
  });
});

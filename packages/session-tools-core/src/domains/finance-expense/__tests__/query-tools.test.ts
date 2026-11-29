import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { SessionToolContext } from '../../../context.ts';
import type { ToolResult } from '../../../types.ts';
import { handleExpenseQueryClaim } from '../../../handlers/finance/query-claim.ts';
import { handleExpenseQueryInvoice } from '../../../handlers/finance/query-invoice.ts';
import { handleExpenseQueryContract } from '../../../handlers/finance/query-contract.ts';
import { handleExpenseQueryPurchaseOrder } from '../../../handlers/finance/query-po.ts';
import { handleExpenseQueryTravel } from '../../../handlers/finance/query-travel.ts';

const fakeContext = {
  fs: {
    readFile: (filePath: string) => readFileSync(filePath, 'utf8'),
  },
  workspacePath: process.cwd(),
} as unknown as SessionToolContext;

interface ExpenseQueryStructuredResult {
  items: Array<{ source_ref: { source_system: string } }>;
  nextCursor?: string;
  retrieval_status: string;
  source_system: string;
}

function readStructuredResult(toolResult: ToolResult): ExpenseQueryStructuredResult {
  return toolResult.structuredContent as unknown as ExpenseQueryStructuredResult;
}

describe('finance query handlers', () => {
  it('returns one claim through expense_query_claim', async () => {
    const toolResult = await handleExpenseQueryClaim(fakeContext, { claimId: 'CLM-0001' });
    const structuredResult = readStructuredResult(toolResult);

    expect(toolResult.isError).toBe(false);
    expect(structuredResult.retrieval_status).toBe('ok');
    expect(structuredResult.source_system).toBe('claim');
    expect(structuredResult.items).toHaveLength(1);
    expect(structuredResult.items[0].source_ref.source_system).toBe('claim');
  });

  it('returns NOT_FOUND for an unknown claim id', async () => {
    const toolResult = await handleExpenseQueryClaim(fakeContext, { claimId: 'CLM-9999' });

    expect(toolResult.isError).toBe(true);
    expect(toolResult.content[0].text.startsWith('[ERROR] NOT_FOUND')).toBe(true);
  });

  it('returns one invoice through expense_query_invoice', async () => {
    const toolResult = await handleExpenseQueryInvoice(fakeContext, { invoiceNo: 'INV-0003' });
    const structuredResult = readStructuredResult(toolResult);

    expect(toolResult.isError).toBe(false);
    expect(structuredResult.source_system).toBe('invoice');
    expect(structuredResult.items).toHaveLength(1);
  });

  it('returns one contract through expense_query_contract', async () => {
    const toolResult = await handleExpenseQueryContract(fakeContext, { contractId: 'CT-0001' });
    const structuredResult = readStructuredResult(toolResult);

    expect(toolResult.isError).toBe(false);
    expect(structuredResult.source_system).toBe('contract');
    expect(structuredResult.items).toHaveLength(1);
  });

  it('returns one purchase order through expense_query_po', async () => {
    const toolResult = await handleExpenseQueryPurchaseOrder(fakeContext, { poId: 'PO-0001' });
    const structuredResult = readStructuredResult(toolResult);

    expect(toolResult.isError).toBe(false);
    expect(structuredResult.source_system).toBe('po');
    expect(structuredResult.items).toHaveLength(1);
  });

  it('returns one travel record through expense_query_travel', async () => {
    const toolResult = await handleExpenseQueryTravel(fakeContext, { travelId: 'TR-0001' });
    const structuredResult = readStructuredResult(toolResult);

    expect(toolResult.isError).toBe(false);
    expect(structuredResult.source_system).toBe('travel');
    expect(structuredResult.items).toHaveLength(1);
  });

  it('returns INVALID_ARGUMENT for a non-string claim id', async () => {
    const toolResult = await handleExpenseQueryClaim(fakeContext, {
      claimId: 123 as unknown as string,
    });

    expect(toolResult.isError).toBe(true);
    expect(toolResult.content[0].text.startsWith('[ERROR] INVALID_ARGUMENT')).toBe(true);
  });
});
